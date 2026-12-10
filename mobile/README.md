# Puestito — App móvil

App Flutter para Android/iOS basada en
[`bagisto/opensource-ecommerce-mobile-app`](https://github.com/bagisto/opensource-ecommerce-mobile-app)
(storefront del comprador vía GraphQL/Bagisto) más el **módulo "Mi puesto"**
para comerciantes: POS, inventario, caja, pedidos y pagos CoDi contra la API
REST de Puestito (`/api/v1`).

## Requisitos

- Flutter `>=3.50` (Dart `>=3.14`), null safety.
- Backend Puestito accesible por HTTPS.
- Opcional: instalación Bagisto para el storefront (GraphQL).

## Setup

```bash
cd mobile
flutter pub get
flutter run \
  --dart-define=PUESITO_API_BASE=http://localhost:3000 \
  --dart-define=API_BASE=https://tu-bagisto.com/graphql \
  --dart-define=STOREFRONT_KEY=tu_storefront_key
```

> En Android emulator usa `http://10.0.2.2:3000` en lugar de localhost.

## Módulo "Mi puesto" (vendedor)

Acceso: **Cuenta → Mi puesto / Vender**. Login con credenciales Puestito
(`POST /api/v1/auth/login` → JWT + refresh token en secure storage).

- **Inicio**: KPIs del día (ventas, efectivo, CoDi), comparativo ayer,
  selector de puesto, acceso rápido a caja.
- **Vender (POS)**: catálogo con búsqueda, carrito, cobro en efectivo,
  CoDi (QR dinámico + confirmación por webhook) o mixto. Idempotencia
  por intento de cobro.
- **Productos**: listar, crear, editar, eliminar.
- **Inventario**: existencias, stock bajo, entradas/salidas/ajustes/mermas.
- **Caja**: apertura con fondo, movimientos, cierre con arqueo.
- **Pedidos**: pedidos marketplace con transiciones de estado.
- **Ventas**: historial, detalle, reembolso, reintento de cobro CoDi.
- **Mercado**: exploración pública (mercados → puestos → productos →
  pedido de recolección).

Las pantallas se muestran según los `permissions` RBAC del backend.

## Tests y análisis

```bash
flutter analyze lib          # sin errores
flutter test test/merchant_models_test.dart
```

> Los tests heredados de Bagisto en `test/` tienen drift preexistente
> (no compilaban antes de este módulo).

## Documentación relacionada

- `../MOBILE_MIGRATION_PLAN.md` — plan y arquitectura.
- `../MOBILE_API_INTEGRATION.md` — contrato API ↔ app.
- `../MOBILE_ARCHITECTURE.md` — estructura interna.
- `../MOBILE_DEPLOYMENT.md` — publicación Android/iOS.
