import 'dart:convert';

import 'package:shared_preferences/shared_preferences.dart';

/// Caché local de solo lectura para uso offline.
///
/// Guarda snapshots JSON de endpoints de consulta (dashboard, catálogo)
/// para que el vendedor pueda ver su información cuando no hay red.
/// Nunca se usan para confirmar operaciones financieras: las ventas,
/// pagos y movimientos siempre requieren conexión y confirmación
/// del servidor.
class OfflineCache {
  static const _prefix = 'puestito_cache_';

  static Future<void> save(String key, Object? data) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(
        '$_prefix$key',
        jsonEncode({'at': DateTime.now().toIso8601String(), 'data': data}),
      );
    } catch (_) {
      // el caché es best-effort; nunca debe romper la app
    }
  }

  /// Devuelve el snapshot guardado o null si no existe / está corrupto.
  static Future<Object?> read(String key) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final raw = prefs.getString('$_prefix$key');
      if (raw == null) return null;
      final decoded = jsonDecode(raw);
      if (decoded is Map && decoded.containsKey('data')) return decoded['data'];
      return decoded;
    } catch (_) {
      return null;
    }
  }

  /// Elimina todas las entradas del caché (p. ej. al cerrar sesión).
  static Future<void> clear() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final keys = prefs.getKeys().where((k) => k.startsWith(_prefix)).toList();
      for (final k in keys) {
        await prefs.remove(k);
      }
    } catch (_) {}
  }
}
