import 'package:flutter/material.dart';
import 'package:shimmer/shimmer.dart';
import '../constants/asset_constants.dart';
import '../theme/puestito_tokens.dart';
import 'puestito_ui.dart';

/// Pantallas y diálogos de estado transversales fieles a Figma:
/// - `Estado vacío · Sin resultados` (73:104)
/// - `Estado de carga · Inicio` (73:159)
/// - `Estado de error · Sin conexión` (73:231)
/// - `Sesión expirada` (77:982)
/// - `Acceso sin permisos` (77:1008)
/// - `Error al guardar` (77:1034)
/// - `Alerta · Cerrar sesión` (80:452)
/// - `Alerta · Permiso de micrófono` (78:2044)
class PuestitoGlobalStates {
  PuestitoGlobalStates._();

  static Widget emptySearch({
    String title = 'Sin resultados',
    String subtitle = 'No encontramos productos o puestos con esa búsqueda.',
    VoidCallback? onReset,
  }) {
    return PuestitoStateView(
      stickerAsset: AppAssets.canelitoBuscando,
      title: title,
      subtitle: subtitle,
      primaryActionLabel: onReset != null ? 'Limpiar búsqueda' : null,
      onPrimaryAction: onReset,
    );
  }

  static Widget offline({
    VoidCallback? onRetry,
    String subtitle =
        'Revisa tu conexión a internet para sincronizar datos en vivo.',
  }) {
    return PuestitoStateView(
      stickerAsset: AppAssets.canelitoSinInternet,
      title: 'Sin conexión',
      subtitle: subtitle,
      primaryActionLabel: onRetry != null ? 'Reintentar' : null,
      onPrimaryAction: onRetry,
    );
  }

  static Widget sessionExpired({required VoidCallback onLogin}) {
    return PuestitoStateView(
      stickerAsset: AppAssets.canelitoEspera,
      title: 'Tu sesión expiró',
      subtitle:
          'Por seguridad cerramos tu sesión. Inicia sesión nuevamente para continuar.',
      primaryActionLabel: 'Iniciar sesión',
      onPrimaryAction: onLogin,
    );
  }

  static Widget noPermission({VoidCallback? onBack}) {
    return PuestitoStateView(
      stickerAsset: AppAssets.canelitoError,
      title: 'Acceso sin permisos',
      subtitle:
          'Tu rol actual no tiene permisos para ver o modificar esta sección.',
      primaryActionLabel: onBack != null ? 'Volver' : null,
      onPrimaryAction: onBack,
    );
  }

  static Widget saveError({
    String? detail,
    required VoidCallback onRetry,
    VoidCallback? onCancel,
  }) {
    return PuestitoStateView(
      stickerAsset: AppAssets.canelitoError,
      title: 'No pudimos guardar',
      subtitle: detail ?? 'Ocurrió un problema al guardar los cambios.',
      primaryActionLabel: 'Intentar de nuevo',
      onPrimaryAction: onRetry,
      secondaryActionLabel: onCancel != null ? 'Cancelar' : null,
      onSecondaryAction: onCancel,
    );
  }

  static Future<bool> confirmLogout(BuildContext context) async {
    final p = PuestitoPalette.of(context);
    final res = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: p.bgSurface,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(28)),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Image.asset(
              AppAssets.canelitoHastaPronto,
              width: 110,
              height: 110,
              fit: BoxFit.contain,
            ),
            const SizedBox(height: 12),
            Text(
              '¿Cerrar sesión?',
              textAlign: TextAlign.center,
              style: PuestitoText.title3(ctx),
            ),
            const SizedBox(height: 6),
            Text(
              'Podrás volver a entrar cuando quieras con tu cuenta de Puestito.',
              textAlign: TextAlign.center,
              style: PuestitoText.subhead(ctx),
            ),
            const SizedBox(height: 20),
            PuestitoTintedButton(
              label: 'Sí, cerrar sesión',
              isDanger: true,
              onPressed: () => Navigator.of(ctx).pop(true),
            ),
            const SizedBox(height: 6),
            PuestitoGhostButton(
              label: 'Cancelar',
              onPressed: () => Navigator.of(ctx).pop(false),
            ),
          ],
        ),
      ),
    );
    return res == true;
  }

  static Future<bool> requestMicrophoneDialog(BuildContext context) async {
    final p = PuestitoPalette.of(context);
    final res = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: p.bgSurface,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(28)),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Image.asset(
              AppAssets.canelitoSoporte,
              width: 110,
              height: 110,
              fit: BoxFit.contain,
            ),
            const SizedBox(height: 12),
            Text(
              'Habla con Canelito',
              textAlign: TextAlign.center,
              style: PuestitoText.title3(ctx),
            ),
            const SizedBox(height: 6),
            Text(
              'Necesitamos acceso al micrófono para escuchar tus consultas y dictar pedidos.',
              textAlign: TextAlign.center,
              style: PuestitoText.subhead(ctx),
            ),
            const SizedBox(height: 20),
            PuestitoPrimaryButton(
              label: 'Permitir micrófono',
              onPressed: () => Navigator.of(ctx).pop(true),
            ),
            const SizedBox(height: 6),
            PuestitoGhostButton(
              label: 'Seguir escribiendo',
              onPressed: () => Navigator.of(ctx).pop(false),
            ),
          ],
        ),
      ),
    );
    return res == true;
  }
}

/// Esqueleto de carga cálido (`Estado de carga · Inicio`, 73:159).
class PuestitoLoadingSkeleton extends StatelessWidget {
  const PuestitoLoadingSkeleton({super.key});

  @override
  Widget build(BuildContext context) {
    final p = PuestitoPalette.of(context);
    return Shimmer.fromColors(
      baseColor: p.fillCrema,
      highlightColor: p.bgSurface,
      child: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          Container(
            height: 48,
            decoration: BoxDecoration(
              color: p.fillCrema,
              borderRadius: BorderRadius.circular(14),
            ),
          ),
          const SizedBox(height: 16),
          Container(
            height: 150,
            decoration: BoxDecoration(
              color: p.fillCrema,
              borderRadius: BorderRadius.circular(28),
            ),
          ),
          const SizedBox(height: 16),
          Row(
            children: List.generate(
              3,
              (i) => Expanded(
                child: Container(
                  height: 90,
                  margin: EdgeInsets.only(right: i < 2 ? 10 : 0),
                  decoration: BoxDecoration(
                    color: p.fillCrema,
                    borderRadius: BorderRadius.circular(20),
                  ),
                ),
              ),
            ),
          ),
          const SizedBox(height: 16),
          Container(
            height: 220,
            decoration: BoxDecoration(
              color: p.fillCrema,
              borderRadius: BorderRadius.circular(20),
            ),
          ),
        ],
      ),
    );
  }
}
