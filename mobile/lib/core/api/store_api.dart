import 'package:dio/dio.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'puestito_api.dart';

/// Cliente REST para los endpoints públicos de tienda `/api/v1/store/*`.
///
/// - Invitados: header `x-guest-token` (UUID persistido en SharedPreferences).
/// - Sesión: si existe access token de Puestito se envía como Bearer.
/// - Desenvuelve el envelope `{ ok, data }` / `{ ok:false, error }`.
class StoreApi {
  StoreApi._();

  static const String _guestTokenKey = 'sf_guest_token';

  static Dio? _dio;
  static Dio get dio => _dio ??= _buildDio();

  /// Fallback del guest token cuando SharedPreferences no está disponible.
  static String? _memoryGuestToken;

  static Dio _buildDio() {
    // Misma base que PuestitoApi (backend Next.js).
    const base = String.fromEnvironment(
      'PUESITO_API_BASE',
      defaultValue: 'https://puestito-psi.vercel.app',
    );
    final client = Dio(
      BaseOptions(
        baseUrl: base,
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
          var guest = _memoryGuestToken;
          try {
            final prefs = await SharedPreferences.getInstance();
            guest = prefs.getString(_guestTokenKey);
            if (guest == null || guest.isEmpty) {
              guest = _newToken();
              await prefs.setString(_guestTokenKey, guest);
            }
          } catch (_) {
            // SharedPreferences no disponible (tests): token en memoria.
            guest ??= _newToken();
            _memoryGuestToken = guest;
          }
          options.headers['x-guest-token'] = guest;

          String? token;
          try {
            token = await PuestitoApi.accessToken;
          } catch (_) {}
          if (token != null && token.isNotEmpty) {
            options.headers['Authorization'] = 'Bearer $token';
          }
          handler.next(options);
        },
      ),
    );
    return client;
  }

  static String _newToken() {
    final now = DateTime.now().microsecondsSinceEpoch;
    return 'guest-$now-${(now % 99991).toRadixString(36)}';
  }

  /// Limpia el token de invitado (p. ej. tras login para fusionar carritos).
  static Future<void> resetGuestToken() async {
    _memoryGuestToken = null;
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.remove(_guestTokenKey);
    } catch (_) {}
  }

  static Future<T> get<T>(
    String path, {
    Map<String, dynamic>? query,
  }) async {
    final res = await dio.get<dynamic>(path, queryParameters: query);
    return _unwrap<T>(res.data);
  }

  static Future<T> post<T>(String path, {Object? data}) async {
    final res = await dio.post<dynamic>(path, data: data);
    return _unwrap<T>(res.data);
  }

  static Future<T> patch<T>(String path, {Object? data}) async {
    final res = await dio.patch<dynamic>(path, data: data);
    return _unwrap<T>(res.data);
  }

  static Future<T> delete<T>(String path, {Object? data}) async {
    final res = await dio.delete<dynamic>(path, data: data);
    return _unwrap<T>(res.data);
  }

  static T _unwrap<T>(dynamic body) {
    if (body is Map<String, dynamic>) {
      if (body['ok'] == true) return body['data'] as T;
      final err = body['error'];
      final message = err is Map
          ? (err['message'] ?? err['error'] ?? 'Error').toString()
          : err?.toString() ?? 'Error';
      throw StoreApiException(message);
    }
    throw const StoreApiException('Respuesta inesperada del servidor');
  }
}

class StoreApiException implements Exception {
  final String message;
  const StoreApiException(this.message);
  @override
  String toString() => message;
}
