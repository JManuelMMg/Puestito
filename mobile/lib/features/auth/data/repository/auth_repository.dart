import 'package:flutter/foundation.dart';

import '../../../../core/api/puestito_api.dart';
import '../../domain/services/auth_storage.dart';
import '../models/auth_models.dart';

/// Repositorio de autenticación del comprador sobre la API REST propia
/// (`/api/v1/auth/*`). Sustituye al repositorio GraphQL de Bagisto.
///
/// La sesión se guarda con [PuestitoApi.saveSession] (FlutterSecureStorage),
/// igual que el login de comerciante, de modo que todos los clientes REST
/// (tienda, cuenta, pedidos) comparten el mismo Bearer token con refresh.
class AuthRepository {
  /// Login con email + password. Persiste la sesión en PuestitoApi.
  Future<AuthSession> login({
    required String email,
    required String password,
  }) async {
    debugPrint('🔐 AuthRepo.login — email: $email');

    final data = await PuestitoApi.publicPost<dynamic>(
      '/api/v1/auth/login',
      data: {'email': email.trim(), 'password': password},
    );
    final map = data as Map<String, dynamic>;
    final userJson = map['user'] as Map<String, dynamic>;

    await PuestitoApi.saveSession(
      accessToken: map['accessToken'].toString(),
      refreshToken: map['refreshToken'].toString(),
      user: userJson,
    );
    await AuthStorage.saveToken(map['accessToken'].toString());
    await AuthStorage.saveUserInfo(
      name: userJson['name']?.toString() ?? email,
      email: userJson['email']?.toString() ?? email,
      userId: userJson['id']?.toString(),
    );

    return AuthSession(
      accessToken: map['accessToken'].toString(),
      refreshToken: map['refreshToken'].toString(),
      user: BuyerUser.fromJson(userJson),
    );
  }

  /// Registro público de comprador. El backend no devuelve token, así que
  /// se encadena un login automático con las mismas credenciales.
  Future<AuthSession> register({
    required String firstName,
    required String lastName,
    required String email,
    required String password,
    required String confirmPassword,
    bool subscribeToNewsletter = true,
    String? phone,
  }) async {
    debugPrint('📝 AuthRepo.register — $firstName $lastName <$email>');

    await PuestitoApi.publicPost<dynamic>(
      '/api/v1/auth/register',
      data: {
        'name': '$firstName $lastName'.trim(),
        'email': email.trim(),
        'password': password,
        if (phone != null && phone.isNotEmpty) 'phone': phone,
      },
    );

    // Auto-login tras registro exitoso.
    return login(email: email, password: password);
  }

  /// Logout: revoca refresh token en servidor y limpia sesión local.
  Future<void> logout() async {
    try {
      await PuestitoApi.logout();
    } catch (e) {
      debugPrint('❌ AuthRepo.logout — API error: $e');
    }
    await PuestitoApi.clearSession();
    await AuthStorage.clearAuth();
    debugPrint('✅ Logged out');
  }

  /// Recuperación de contraseña: el backend aún no tiene proveedor de
  /// correo configurado, por lo que no existe endpoint. Se conserva el
  /// método para que la UI muestre un mensaje claro.
  Future<String> forgotPassword({required String email}) async {
    throw const AuthException(
      'La recuperación de contraseña aún no está disponible. '
      'Contacta al puesto o mercado donde compraste.',
    );
  }
}

/// Custom exception for auth errors
class AuthException implements Exception {
  final String message;
  const AuthException(this.message);

  @override
  String toString() => message;
}
