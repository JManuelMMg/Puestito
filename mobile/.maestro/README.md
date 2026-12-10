# Pruebas E2E con Maestro — módulo Puesto (comerciante)

Flujos YAML para la app Flutter (`mobile/`). Cubren el módulo de vendedor
que no existe en el repo base de Bagisto: login de comerciante, home con
KPIs y acceso al POS.

## Requisitos

1. Maestro CLI instalado (`curl -Ls "https://get.maestro.mobile.dev" | bash`).
2. Emulador/dispositivo con la app instalada:

   ```bash
   flutter run --dart-define=PUESITO_API_BASE=https://<backend> \
     --dart-define=API_BASE=https://<bagisto> \
     --dart-define=STOREFRONT_KEY=<key>
   ```

   o un APK release compilado con los mismos dart-defines.

3. Backend Puestito corriendo y accesible desde el emulador
   (`10.0.2.2` para localhost en Android emulator).
4. Un usuario de prueba con rol MERCHANT/CASHIER y puesto asignado.

## Variables de entorno

Los flujos aceptan credenciales por entorno:

```bash
export MERCHANT_EMAIL=comerciante@puestito.mx
export MERCHANT_PASSWORD=********
maestro test .maestro/merchant-login-submit.yaml
```

## Flujos

| Archivo | Qué valida |
|---|---|
| `merchant-entry.yaml` | Navegación Cuenta → "Mi puesto / Vender" → pantalla de login |
| `merchant-login-submit.yaml` | Login real contra `/api/v1/auth/login` → home del puesto |
| `pos-smoke.yaml` | Login → módulo Vender → pantalla POS |

## Notas

- Los selectores usan texto en español porque el módulo Puesto tiene
  strings hardcodeados en español (no pasa por `AppLocalizations`).
- La pestaña "Cuenta" depende del locale del dispositivo; los flujos la
  buscan como "Cuenta" y "Account" (ambas `optional`).
- No usar `clearState` en iOS: los tokens viven en Keychain/secure
  storage y persistirían entre corridas.
