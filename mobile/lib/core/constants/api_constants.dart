/// Single source of truth for backend endpoints.
///
/// Override at build time:
///   flutter run --dart-define=PUESITO_API_BASE=https://tu-backend.vercel.app
class ApiEnv {
  const ApiEnv._();

  /// Backend Puestito (API REST `/api/v1/*`).
  static const String apiBase = String.fromEnvironment(
    'PUESITO_API_BASE',
    defaultValue: 'https://puestito-psi.vercel.app',
  );

  /// Origen del API (sin path), usado para resolver URLs relativas.
  static const String base = apiBase;

  /// Frontend web (storefront) para enlaces compartibles.
  static const String webBase = String.fromEnvironment(
    'PUESITO_WEB_BASE',
    defaultValue: 'https://puestito-psi.vercel.app',
  );
}
