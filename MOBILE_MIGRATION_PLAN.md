# MOBILE_MIGRATION_PLAN — Puestito → Flutter

> **Estado**: documento histórico de la etapa de migración. La migración a
> REST ya se completó: no existe GraphQL ni dependencia de Bagisto en web ni
> en móvil. Ver `BAGISTO_REMOVAL_REPORT.md` para el estado final.

## 1. Arquitectura actual

- **Web**: Next.js (App Router) en Vercel.
- **API**: REST `/api/v1/*` (Next.js route handlers) + GraphQL `/api/graphql` (Bagisto).
- **BD**: PostgreSQL (Neon) + Prisma.
- **Auth web**: NextAuth (sesión por cookies).
- **Pagos**: CoDi/PEY (QR dinámico + webhook), Stripe Checkout, efectivo.
- **RBAC**: 8 roles (`SUPER_ADMIN` … `CUSTOMER`) con permisos `recurso:accion` en `src/lib/authz.ts`.

## 2. Arquitectura propuesta (implementada)

```
┌─────────────┐   REST /api/v1 (Bearer JWT)   ┌──────────────────┐
│  Flutter    │ ────────────────────────────► │  Next.js API     │
│  (mobile/)  │ ◄──────────────────────────── │  + Prisma + Neon │
│  Base:      │   { ok, data } envelope       │                  │
│  Bagisto    │                               │  Auth móvil:     │
│  storefront │   Bearer accessToken (15m)    │  JWT HS256 +     │
│  + módulo   │   + refreshToken opaco (30d,  │  refresh rotativo│
│  "Puesto"   │     hash SHA-256 en BD)       │  en Puestito-    │
└─────────────┘                               │  Session         │
                                              └──────────────────┘
```

- La app móvil **es el repo `bagisto/opensource-ecommerce-mobile-app`** como base
  (storefront de comprador, GraphQL/Bagisto) más un **módulo `merchant/`** que
  consume la API REST de Puestito para el lado vendedor (POS, inventario, caja,
  pedidos, ventas, CoDi).
- No se duplicó lógica de negocio: todo cálculo financiero (precios, totales,
  stock, estados de pedido, confirmación de pagos) lo hace el backend.

## 3. Adaptaciones de backend realizadas

| Cambio | Archivo | Motivo |
|---|---|---|
| Auth móvil JWT | `src/lib/jwt.ts`, `src/app/api/v1/auth/{login,refresh,logout,me}` | Sesiones por cookie no sirven en móvil; access token 15m + refresh token opaco rotativo con revocación (`PuestitoSession`). |
| Bearer en toda la API | `src/lib/api.ts` (`getPrincipalFromRequest`, `requirePrincipalFromRequest`, `requirePermissionFromRequest`) + 33 route handlers | Antes solo aceptaban cookie NextAuth. Ahora aceptan `Authorization: Bearer` **o** cookie (web sigue igual). |
| Fix rotación refresh | `rotateMobileRefreshToken` devuelve `userId` | El endpoint `/auth/refresh` verificaba el token ya revocado → siempre 401. |
| Endpoint público de mercados | `GET /api/v1/storefront/markets` | Rol `CUSTOMER` no tiene `market:read`; el marketplace móvil necesita listar mercados activos. |
| Rate limit login | `checkLoginAttempts` (existente) | Protección brute-force en `/auth/login`. |

**CSRF**: los endpoints de escritura validan `x-csrf-token` = HMAC(userId). La app
móvil lo obtiene de `GET /api/v1/csrf` (con Bearer) y lo reenvía en cada POST/PATCH/DELETE.

## 4. Inventario de funcionalidades

### Módulo vendedor (`lib/features/merchant/`)

| Pantalla | Endpoint(s) | Estado |
|---|---|---|
| Login/logout/sesión | `auth/login`, `auth/refresh`, `auth/logout`, `auth/me`, `csrf` | ✅ |
| Dashboard del día | `GET /dashboard` | ✅ |
| POS (catálogo, carrito, cobro) | `GET /products`, `POST /sales` | ✅ |
| Cobro CoDi QR + polling | `POST /codi/qr`, `GET /codi/status` | ✅ |
| Historial y detalle de ventas | `GET /sales`, `GET /sales/[id]`, `POST /sales/[id]/refund` | ✅ |
| Productos CRUD | `GET/POST /products`, `PATCH/DELETE /products/[id]` | ✅ |
| Inventario y movimientos | `GET/POST /inventory` | ✅ |
| Caja (apertura, movimientos, cierre/arqueo) | `GET/POST /cash/sessions`, `POST .../close`, `POST /cash/movements` | ✅ |
| Pedidos marketplace y transiciones | `GET /orders`, `PATCH /orders/[id]` | ✅ |
| Marketplace comprador | `storefront/markets`, `markets/[id]/stalls`, `products/search`, `POST /orders`, `stalls/[id]/reviews` | ✅ |

### Storefront (heredado de Bagisto)

Home, categorías, producto, carrito, checkout, cuenta, pedidos, reseñas,
búsqueda — sin cambios; sigue usando GraphQL de Bagisto.

## 5. Mapeo pantallas web → Flutter

| Web (Next.js) | Flutter |
|---|---|
| `/dashboard` vendedor | `MerchantHomePage` (KPIs del día + accesos) |
| `/pos` | `PosPage` + `_CheckoutSheet` + `CodiPaymentPage` |
| `/products` | `ProductsPage` |
| `/inventory` | `InventoryPage` |
| `/cash` | `CashPage` |
| `/orders` | `OrdersPage` |
| `/sales` | `SalesPage` |
| Storefront público | `MarketplacePage` + módulos Bagisto existentes |

## 6. Endpoints usados por la app

Ver `MOBILE_API_INTEGRATION.md` para el contrato completo.

## 7. Riesgos técnicos

- **Tokens**: access token 15 min; la app renueva automáticamente en 401.
  Si el refresh token expira (30d) o es revocado → logout y re-login.
- **CoDi**: la venta queda `PENDING_PAYMENT`; el QR NUNCA confirma el pago —
  solo el webhook PEY lo hace. La app hace polling de `codi/status`.
- **Promo prices**: `promoPrice` (< `price`) aplica en POS y pedidos por
  igual (regla unificada en `createSale` y `/orders`).
- **Offline**: no implementado en esta iteración (las ventas requieren red por
  idempotencia/stock). Pendiente: cola de sincronización.
- **iOS**: requiere macOS + Xcode; solo se verificó `flutter analyze` y tests.
- **Bagisto GraphQL**: el storefront depende de una instalación Bagisto
  configurada (`API_BASE` + `STOREFRONT_KEY`); sin ella esas pantallas fallan,
  pero el módulo Puesto funciona independiente.

## 8. Fases

1. ✅ Auditoría + auth móvil JWT en backend + Bearer en API.
2. ✅ Base Flutter (Bagisto) + módulo `merchant/` con API client.
3. ✅ Login, dashboard, POS con cobro efectivo/CoDi/mixto.
4. ✅ Productos, inventario, caja, pedidos, ventas.
5. ✅ Marketplace comprador (mercados → puestos → búsqueda → pedido).
6. ⏳ Pruebas E2E (Maestro), offline, notificaciones push, publicación.
