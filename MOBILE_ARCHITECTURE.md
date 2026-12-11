# MOBILE_ARCHITECTURE — App Flutter de Puestito

## Base

La app vive en `mobile/` (paquete Flutter `puestito`). La base provenía del
código abierto `bagisto/opensource-ecommerce-mobile-app`, pero ya no tiene
dependencia de Bagisto: todo el comprador usa la API REST propia
`/api/v1/*` vía `StoreApi` (Dio) y `graphql_flutter` fue eliminado.
Se conserva el stack **flutter_bloc** y las convenciones del repo
(repository + bloc/cubit, `MaterialPageRoute`, `AppColors`).

## Estructura

```
mobile/lib/
  core/
    api/
      puestito_api.dart        # Cliente REST Puestito (Dio): Bearer, refresh
                               # automático en 401, CSRF, envelope {ok,data}
    api/store_api.dart       # Cliente REST tienda (/api/v1/store/*)
    ... (theme, widgets propios)
  features/
    merchant/                  # ← NUEVO: lado vendedor Puestito
      data/
        merchant_models.dart   # Modelos tipados (fromJson) + helpers de dinero
        merchant_repository.dart # Todas las llamadas /api/v1
      presentation/
        merchant_auth_cubit.dart # Sesión Puestito (login/restore/logout)
        merchant_login_page.dart
        merchant_home_page.dart  # Hub: dashboard + selector de puesto + módulos
        pos_page.dart            # POS: catálogo, búsqueda, carrito, cobro
        codi_payment_page.dart   # QR CoDi + polling de confirmación
        products_page.dart       # CRUD productos
        inventory_page.dart      # Existencias + movimientos
        cash_page.dart           # Caja: abrir/movimientos/cerrar/arqueo
        orders_page.dart         # Pedidos marketplace + transiciones
        sales_page.dart          # Ventas: historial, detalle, reembolso, reintento CoDi
        marketplace_page.dart    # Storefront comprador (endpoints públicos)
    ... (features comprador: auth, cart, checkout, home, account, search...)
```

## Capas

- **data**: `merchant_models.dart` (JSON → objetos) + `merchant_repository.dart`
  (1 método por endpoint). Sin lógica de negocio.
- **presentation**: páginas con estado local (`setState`) + `MerchantAuthCubit`
  (Bloc) para la sesión. Las pantallas se filtran por `permissions[]` del JWT.
- **core/api**: `PuestitoApi` — Dio singleton con interceptor que:
  1. adjunta `Authorization: Bearer`,
  2. en 401 llama `/auth/refresh` (single-flight) y reintenta,
  3. `post/patch/delete` añaden `x-csrf-token` (obtenido de `/api/v1/csrf`).

## Estado y sesión

- Tokens en `flutter_secure_storage` (Keystore/Keychain); perfil y puesto
  seleccionado en `shared_preferences`.
- `MerchantAuthCubit`: `unknown → unauthenticated | authenticated`.
  `restore()` valida sesión y refresca `/auth/me` (roles/permisos actuales).
- Logout: `POST /auth/logout` (revoca refresh) + borrado local.

## Seguridad

- Nunca se guardan secretos PEY/Stripe en la app.
- Los pagos CoDi solo se confirman por estado del backend (webhook PEY).
- Permisos RBAC aplicados en backend; la UI solo ocita módulos sin permiso.
- CSRF token por usuario para escrituras (requerido por el backend).

## Decisiones

- **Bloc/Cubit** (no Riverpod/GoRouter): stack conservado del repo base.
- **Dio** para toda la API REST propia (`/api/v1/*` y `/api/v1/store/*`); no hay GraphQL.
- **Sin Freezed**: modelos manuales `fromJson` como el resto del repo.
- **Dinero**: `toCents()` a `int` para totales de carrito; el backend recibe
  `double` con 2 decimales y calcula con `Decimal`.
- **Puesto seleccionado**: persistido en prefs; el dashboard devuelve los
  stalls del principal.

## Variables de entorno / dart-define

| Variable | Uso | Default |
|---|---|---|
| `PUESITO_API_BASE` | Backend Puestito (REST `/api/v1/*`) | `http://localhost:3000` |
| `PUESITO_WEB_BASE` | URL pública del storefront web (enlaces compartibles) | `http://localhost:3000` |

## Build

```bash
flutter pub get
flutter run --dart-define=PUESITO_API_BASE=https://api.puestito.mx \
            --dart-define=PUESITO_WEB_BASE=https://puestito.mx
```
