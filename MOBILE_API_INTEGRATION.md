# MOBILE_API_INTEGRATION — Contrato API ↔ Flutter

Base URL: `PUESITO_API_BASE` (dart-define; default `http://localhost:3000`).

Envelope: `{ ok: true, data }` / `{ ok: false, error }`. Errores: 400 validación,
401 no autenticado, 403 permiso/CSRF, 404, 409 conflicto, 422 regla de negocio.

## Autenticación móvil

| Método | Ruta | Body → Respuesta |
|---|---|---|
| POST | `/api/v1/auth/login` | `{email,password}` → `{accessToken, refreshToken, refreshTokenExpiresAt, user{id,email,name,roles,permissions,stallIds,marketIds,organizationIds,isSuperAdmin}}` |
| POST | `/api/v1/auth/refresh` | `{refreshToken}` → nuevos tokens (rotación: el anterior queda revocado) |
| POST | `/api/v1/auth/logout` | `{refreshToken}` → revoca sesión |
| GET | `/api/v1/auth/me` | Bearer → `{user{...}}` |
| GET | `/api/v1/csrf` | Bearer → `{token}` (HMAC userId; requerido en `x-csrf-token` para POST/PATCH/DELETE) |

- Access token: JWT HS256, 15 min, claims `sub,roles,stallIds,marketIds,organizationIds,type:"access"`.
- Refresh token: opaco, 30 días, hash SHA-256 en `PuestitoSession`, con rotación y `revokedAt`.
- Todos los endpoints `/api/v1/*` aceptan `Authorization: Bearer <accessToken>`
  **o** sesión cookie (web). La app renueva el access token automáticamente en 401.

## Endpoints consumidos por el módulo `merchant/`

| Método | Ruta | Uso en app |
|---|---|---|
| GET | `/api/v1/dashboard?stallId=` | Home: KPIs hoy/ayer, stalls, sesión abierta, ventas recientes |
| GET/POST | `/api/v1/products?stallId=&q=` | POS catálogo y página Productos |
| PATCH/DELETE | `/api/v1/products/[id]` | Editar/eliminar producto |
| GET | `/api/v1/sales?stallId=&take=` | Historial de ventas |
| GET | `/api/v1/sales/[id]` | Detalle (items + payments) |
| POST | `/api/v1/sales` | Cobro POS. Body: `{stallId, items:[{productId,name,quantity,unitPrice}], paymentMethod:"CASH"|"CODI"|"MIXED", discountTotal?, cashAmount?, codiAmount?, notes?, idempotencyKey?}` → `{saleId,number,status,total}` |
| POST | `/api/v1/sales/[id]/refund` | Reembolso `{amount?,reason?,restoreStock?}` (permiso `sale:refund`) |
| POST | `/api/v1/codi/qr` | `{stallId,saleId?,amount,concept?,expiration?}` → `{qr{qrString,...}}` |
| GET | `/api/v1/codi/status?saleId=` | Polling → `{isPaid, paymentStatus, status}` |
| GET | `/api/v1/inventory?stallId=` | Existencias |
| POST | `/api/v1/inventory` | `{productId,type:"ENTRY"|"EXIT"|"ADJUSTMENT"|"MERMA",quantity,reason?}` |
| GET/POST | `/api/v1/cash/sessions` | `{stallId,openingFloat}` abrir; lista sesiones |
| POST | `/api/v1/cash/sessions/[id]/close` | `{countedCash,closingNotes?}` arqueo |
| POST | `/api/v1/cash/movements` | `{cashSessionId,type:"CASH_IN"|"CASH_OUT"|"ADJUSTMENT",amount,description?}` |
| GET | `/api/v1/orders?stallId=&status=` | Pedidos marketplace |
| PATCH | `/api/v1/orders/[id]` | `{status:"CONFIRMED"|"READY"|"COMPLETED"|"CANCELLED"|"REJECTED"}` |
| GET | `/api/v1/customers?stallId=&q=` | Clientes del puesto |
| GET | `/api/v1/notifications` | Notificaciones |

## Endpoints públicos (storefront móvil)

| Método | Ruta | Uso |
|---|---|---|
| GET | `/api/v1/storefront/markets` | Lista mercados ACTIVE (nuevo) |
| GET | `/api/v1/markets/[id]/stalls` | Puestos del mercado (público) |
| GET | `/api/v1/products/search?q=&marketId=` | Búsqueda pública con precio/promo/stall/rating/coords |
| GET | `/api/v1/stalls/[id]/reviews` | Rating + últimas 20 reseñas |
| POST | `/api/v1/stalls/[id]/reviews` | Crear reseña `{rating,comment?,name?}` |
| POST | `/api/v1/orders` | Pedido de recolección `{stallId,items:[{productId,quantity}],customerName?,customerPhone?,notes?}` (público; pago en el puesto) |

## Reglas críticas

1. **Pagos**: `POST /sales` con `CODI`/`MIXED` crea venta `PENDING_PAYMENT`.
   El pago solo se confirma cuando el webhook PEY (`/api/v1/webhooks/pey`)
   marca el `Payment` como `CONFIRMED`. La app hace polling de `codi/status`
   y NUNCA marca pagado localmente.
2. **Idempotencia**: `POST /sales` acepta `idempotencyKey`; la app genera una
   por intento de cobro para evitar ventas duplicadas en reintentos.
3. **Dinero**: el backend usa `Decimal`. La app convierte a centavos (int)
   para totales de carrito y envía `double` con 2 decimales.
4. **Precios**: `promoPrice` aplica cuando es menor que `price`, tanto en
   POS (`createSale`) como en pedidos marketplace. La app muestra y cobra
   el precio efectivo.
5. **Estados de pedido**: `PENDING → CONFIRMED → READY → COMPLETED`
   (+`REJECTED`/`CANCELLED`). Solo transiciones válidas; el backend valida.
6. **Inventario**: las ventas en efectivo descuentan stock al confirmarse;
   las CoDi descuentan al confirmarse el pago (webhook).
