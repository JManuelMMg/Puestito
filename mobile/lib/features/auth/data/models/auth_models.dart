/// Modelos de autenticación del comprador sobre la API REST de Puestito
/// (`/api/v1/auth/*`). Sustituyen a los modelos GraphQL de Bagisto.

class BuyerUser {
  final String id;
  final String email;
  final String name;
  final String? phone;
  final List<String> roles;

  const BuyerUser({
    required this.id,
    required this.email,
    required this.name,
    this.phone,
    this.roles = const [],
  });

  factory BuyerUser.fromJson(Map<String, dynamic> json) {
    return BuyerUser(
      id: json['id']?.toString() ?? '',
      email: json['email']?.toString() ?? '',
      name: json['name']?.toString() ?? '',
      phone: json['phone']?.toString(),
      roles: (json['roles'] as List? ?? []).map((e) => e.toString()).toList(),
    );
  }
}

/// Sesión devuelta por POST /api/v1/auth/login.
class AuthSession {
  final String accessToken;
  final String refreshToken;
  final BuyerUser user;

  const AuthSession({
    required this.accessToken,
    required this.refreshToken,
    required this.user,
  });
}
