# MOBILE_DEPLOYMENT — Publicación de la app Puestito

## Requisitos

- Flutter stable (verificado con 3.50.2 / Dart 3.14.2, JDK 17).
- Android: Android SDK con NDK 28.2.13676358 y **cmdline-tools** instalados
  (`Sdk/cmdline-tools/latest` — lo necesita `flutter build appbundle` para
  verificar que los símbolos de debug fueron extraídos). AGP 9.3.1 +
  Gradle 9.5 + built-in Kotlin ya configurados en `mobile/android/`.
- iOS: macOS + Xcode 15+, CocoaPods, cuenta Apple Developer.

## Configuración

```bash
cd mobile
flutter pub get
```

Variables en tiempo de build (`--dart-define`):

| Variable | Descripción |
|---|---|
| `PUESITO_API_BASE` | URL pública del backend Puestito, p. ej. `https://puestito.vercel.app` |
| `API_BASE` | URL GraphQL de Bagisto (storefront) |
| `STOREFRONT_KEY` | Storefront key de Bagisto |

> Nunca pongas secretos de servidor (PEY, Stripe secret, NEXTAUTH_SECRET)
> en la app ni en dart-defines públicos.

## Android

```bash
# android/app/build.gradle.kts — applicationId, versionName/versionCode
# NOTA: el buildType release firma hoy con la debug key (placeholder).
# Para Play Store generar un upload keystore y configurar signingConfigs
# + key.properties antes de subir el AAB.
flutter build appbundle --release \
  --dart-define=PUESITO_API_BASE=https://... \
  --dart-define=API_BASE=https://... \
  --dart-define=STOREFRONT_KEY=...
# APK de prueba: flutter build apk --release (misma firma debug por ahora)
```

`lint.checkReleaseBuilds = false` está activo en `app/build.gradle.kts`
porque `lintVitalAnalyzeRelease` de `camera_android` crashea con el JDK
del toolchain; quitarlo cuando el plugin se actualice.

## iOS

```bash
cd ios && pod install
flutter build ipa --release --dart-define=...
```

App Store Connect: revisar `Info.plist` (NSCameraUsageDescription,
NSPhotoLibraryUsageDescription ya incluidos por image_picker/camera de la base).

## Notificaciones

Las notificaciones llegan al inbox dentro de la app
(`GET /api/v1/notifications`). No hay push notifications: la app no
usa ningún servicio externo de mensajería.

## Checklist pre-release

- [ ] `PUESITO_API_BASE` apunta a producción (HTTPS).
- [ ] Probar login + refresh en dispositivo real.
- [ ] Probar cobro efectivo y CoDi E2E contra backend real.
- [ ] `flutter analyze lib` sin errores.
- [ ] `flutter test` — 391/391 en verde (commit `5dfa4ca`).
- [ ] `flutter build apk --debug`, `--release` y `appbundle --release`
      verificados en Windows (JDK 17 vía `flutter config --jdk-dir`).
- [ ] Iconos/splash de Puestito (la base trae assets Bagisto).
- [ ] Privacy policy / data safety (Play) y App Privacy (Apple).

## Rollback / compatibilidad

La app es backwards-compatible con la API: usa solo endpoints existentes +
los nuevos (`auth/*`, `storefront/markets`) que no rompen la web.
