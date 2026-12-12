import 'dart:async';
import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Cliente HTTP para la API REST de Puestito (`/api/v1`).
///
/// - Autenticación Bearer (JWT access token de 15 min + refresh token opaco).
/// - Rotación automática del access token en 401.
/// - Header `x-csrf-token` en requests de escritura (obtenido de /api/v1/csrf).
/// - Desenvuelve el envelope `{ ok, data }` / `{ ok:false, error }`.
///
/// Configurar en build:
///   flutter run --dart-define=PUESITO_API_BASE=https://tu-backend.vercel.app
class PuestitoApi {
  PuestitoApi._();

  static const String _baseUrl = String.fromEnvironment(
    'PUESITO_API_BASE',
    defaultValue: 'https://puestito-psi.vercel.app',
  );

  static const FlutterSecureStorage _secure = FlutterSecureStorage(
    aOptions: AndroidOptions(encryptedSharedPreferences: true),
  );

  static const String _accessTokenKey = 'puestito_access_token';
  static const String _refreshTokenKey = 'puestito_refresh_token';
  static const String _csrfTokenKey = 'puestito_csrf_token';
  static const String _userKey = 'puestito_user';
  static const String _stallKey = 'puestito_stall_id';

  static Dio? _dio;
  static Dio get dio => _dio ??= _buildDio();

  static bool _refreshing = false;
  static Completer<bool>? _refreshCompleter;

  static Dio _buildDio() {
    final client = Dio(
      BaseOptions(
        baseUrl: _baseUrl,
        connectTimeout: const Duration(seconds: 15),
        receiveTimeout: const Duration(seconds: 30),
        // Identifica a la app móvil de Puestito ante los endpoints "solo app".
        headers: {
          'Accept': 'application/json',
          'X-Puestito-Client': 'mobile',
        },
      ),
    );

    client.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) async {
          final token = await _secure.read(key: _accessTokenKey);
          if (token != null && token.isNotEmpty) {
            options.headers['Authorization'] = 'Bearer $token';
          }
          handler.next(options);
        },
        onError: (error, handler) async {
          final opts = error.requestOptions;
          final isAuthEndpoint = opts.path.contains('/auth/');
          if (error.response?.statusCode == 401 &&
              !isAuthEndpoint &&
              opts.extra['retried'] != true &&
              await hasSession()) {
            final refreshed = await _refreshSession();
            if (refreshed) {
              opts.extra['retried'] = true;
              try {
                final response = await dio.fetch(opts);
                return handler.resolve(response);
              } catch (_) {
                return handler.next(error);
              }
            }
          }
          handler.next(error);
        },
      ),
    );
    return client;
  }

  // ── Session storage ──────────────────────────────────────────────

  static Future<void> saveSession({
    required String accessToken,
    required String refreshToken,
    required Map<String, dynamic> user,
  }) async {
    await _secure.write(key: _accessTokenKey, value: accessToken);
    await _secure.write(key: _refreshTokenKey, value: refreshToken);
    await _secure.delete(key: _csrfTokenKey);
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_userKey, jsonEncode(user));
  }

  static Future<String?> get accessToken =>
      _secure.read(key: _accessTokenKey);

  static Future<void> saveUser(Map<String, dynamic> user) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_userKey, jsonEncode(user));
  }

  static Future<bool> hasSession() async {
    final token = await _secure.read(key: _accessTokenKey);
    return token != null && token.isNotEmpty;
  }

  static Future<Map<String, dynamic>?> currentUser() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_userKey);
    if (raw == null) return null;
    try {
      final decoded = jsonDecode(raw);
      return decoded is Map<String, dynamic> ? decoded : null;
    } catch (_) {
      return null;
    }
  }

  static Future<bool> hasPermission(String permission) async {
    final user = await currentUser();
    final perms = user?['permissions'];
    if (perms is List) return perms.contains(permission);
    return false;
  }

  static Future<List<String>> stallIds() async {
    final user = await currentUser();
    final ids = user?['stallIds'];
    if (ids is List) return ids.map((e) => e.toString()).toList();
    return const [];
  }

  static Future<String?> selectedStallId() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getString(_stallKey);
  }

  static Future<void> selectStall(String stallId) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_stallKey, stallId);
  }

  static Future<void> clearSession() async {
    await _secure.delete(key: _accessTokenKey);
    await _secure.delete(key: _refreshTokenKey);
    await _secure.delete(key: _csrfTokenKey);
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_userKey);
    await prefs.remove(_stallKey);
  }

  // ── CSRF ─────────────────────────────────────────────────────────

  /// Asegura un token CSRF válido para requests de escritura.
  /// Los clientes móviles lo obtienen de GET /api/v1/csrf con Bearer.
  static Future<String?> ensureCsrfToken() async {
    final prefs = await SharedPreferences.getInstance();
    final cached = prefs.getString(_csrfTokenKey);
    if (cached != null && cached.isNotEmpty) return cached;
    try {
      final data = await get<dynamic>('/api/v1/csrf');
      final csrf = data is Map ? data['token']?.toString() : null;
      if (csrf != null && csrf.isNotEmpty) {
        await prefs.setString(_csrfTokenKey, csrf);
        return csrf;
      }
    } catch (_) {
      // sin CSRF disponible
    }
    return null;
  }

  static Future<void> invalidateCsrf() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_csrfTokenKey);
  }

  // ── Refresh ──────────────────────────────────────────────────────

  static Future<bool> _refreshSession() async {
    if (_refreshing) {
      return _refreshCompleter?.future ?? false;
    }
    _refreshing = true;
    _refreshCompleter = Completer<bool>();
    try {
      final refreshToken = await _secure.read(key: _refreshTokenKey);
      if (refreshToken == null || refreshToken.isEmpty) {
        _refreshCompleter!.complete(false);
        return false;
      }
      final raw = Dio(BaseOptions(baseUrl: _baseUrl));
      final res = await raw.post<Map<String, dynamic>>(
        '/api/v1/auth/refresh',
        data: {'refreshToken': refreshToken},
      );
      final data = res.data?['data'];
      if (res.data?['ok'] == true && data is Map<String, dynamic>) {
        await _secure.write(
          key: _accessTokenKey,
          value: data['accessToken'].toString(),
        );
        await _secure.write(
          key: _refreshTokenKey,
          value: data['refreshToken'].toString(),
        );
        final user = data['user'];
        if (user is Map<String, dynamic>) {
          final prefs = await SharedPreferences.getInstance();
          await prefs.setString(_userKey, jsonEncode(user));
        }
        _refreshCompleter!.complete(true);
        return true;
      }
      _refreshCompleter!.complete(false);
      return false;
    } catch (_) {
      _refreshCompleter!.complete(false);
      return false;
    } finally {
      _refreshing = false;
    }
  }

  /// Logout local + revocación del refresh token en servidor.
  static Future<void> logout() async {
    try {
      final refreshToken = await _secure.read(key: _refreshTokenKey);
      if (refreshToken != null && refreshToken.isNotEmpty) {
        await dio.post<dynamic>(
          '/api/v1/auth/logout',
          data: {'refreshToken': refreshToken},
        );
      }
    } catch (_) {
      // el logout local continúa aunque falle la red
    }
    await clearSession();
  }

  // ── HTTP helpers ─────────────────────────────────────────────────

  static Future<T> get<T>(String path, {Map<String, dynamic>? query}) async {
    final res = await dio.get<dynamic>(path, queryParameters: query);
    return _unwrap<T>(res.data);
  }

  /// GET autenticado que devuelve el body crudo (p. ej. descargas CSV de
  /// /api/v1/exports que no usan el envelope `{ok, data}`).
  static Future<String> getText(
    String path, {
    Map<String, dynamic>? query,
  }) async {
    final res = await dio.get<String>(
      path,
      queryParameters: query,
      options: Options(responseType: ResponseType.plain),
    );
    return res.data ?? '';
  }

  static Future<T> post<T>(
    String path, {
    Object? data,
    Map<String, dynamic>? query,
    bool idempotent = false,
  }) async {
    final csrf = await ensureCsrfToken();
    final res = await dio.post<dynamic>(
      path,
      data: data,
      queryParameters: query,
      options: Options(
        headers: {
          'x-csrf-token': ?csrf,
          if (idempotent) 'Idempotency-Key': _uuid(),
        },
      ),
    );
    return _unwrap<T>(res.data);
  }

  static Future<T> patch<T>(String path, {Object? data}) async {
    final csrf = await ensureCsrfToken();
    final res = await dio.patch<dynamic>(
      path,
      data: data,
      options: Options(headers: {'x-csrf-token': ?csrf}),
    );
    return _unwrap<T>(res.data);
  }

  static Future<T> delete<T>(String path) async {
    final csrf = await ensureCsrfToken();
    final res = await dio.delete<dynamic>(
      path,
      options: Options(headers: {'x-csrf-token': ?csrf}),
    );
    return _unwrap<T>(res.data);
  }

  /// Petición sin autenticación (endpoints públicos).
  static Future<T> publicGet<T>(String path, {Map<String, dynamic>? query}) async {
    final res = await dio.get<dynamic>(path, queryParameters: query);
    return _unwrap<T>(res.data);
  }

  static Future<T> publicPost<T>(String path, {Object? data}) async {
    final res = await dio.post<dynamic>(path, data: data);
    return _unwrap<T>(res.data);
  }

  static T _unwrap<T>(dynamic body) {
    if (body is Map<String, dynamic>) {
      if (body['ok'] == true) return body['data'] as T;
      final err = body['error'];
      final message = err is Map
          ? (err['message'] ?? err['error'] ?? 'Error').toString()
          : err?.toString() ?? 'Error';
      throw PuestitoApiException(message);
    }
    throw const PuestitoApiException('Respuesta inesperada del servidor');
  }

  static String _uuid() {
    final now = DateTime.now().microsecondsSinceEpoch;
    return 'mob-${now.toRadixString(36)}-${(now % 9973).toRadixString(36)}';
  }
}

class PuestitoApiException implements Exception {
  final String message;
  const PuestitoApiException(this.message);
  @override
  String toString() => message;
}
