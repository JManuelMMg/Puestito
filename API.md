# Puestito — API v1

Todas las rutas cuelgan de `/api/v1`. La autenticación usa la sesión de
NextAuth (`getServerSession`) **o** un Bearer JWT móvil
(`Authorization: Bearer <accessToken>`), emitido por `/api/v1/auth/login`.
Los permisos se validan en backend con RBAC — nunca confiar en el frontend.

Respuestas: `{ ok: true, data }` o `{ ok: false, error }` con código HTTP
apropiado (400 validación, 401 sin sesión, 403 sin permiso, 404, 409 conflicto,
422 regla de negocio).

## Autenticación móvil (JWT)

| Método | Ruta | Descripción |
|---|---|---|
| POST | `/api/v1/auth/login` | Login móvil `{email,password}` → `{accessToken (JWT 15m), refreshToken (opaco 30d), user{roles,permissions,stallIds,...}}`. Rate-limited. |
| POST | `/api/v1/auth/refresh` | Rotación `{refreshToken}` → nuevos tokens (el anterior queda revocado). |
| POST | `/api/v1/auth/logout` | Revoca el refresh token `{refreshToken}`. |
| GET | `/api/v1/auth/me` | Perfil del usuario autenticado (Bearer). |
| GET | `/api/v1/csrf` | Token CSRF de la sesión (HMAC userId) para requests de escritura; la app móvil lo reenvía en `x-csrf-token`. |

Las sesiones se persisten en `PuestitoSession` (hash SHA-256 del refresh token,
`expiresAt`, `revokedAt`).

## Notificaciones

Las notificaciones llegan al inbox de `GET /api/v1/notifications` dentro de
la app (se envían push solo si el canal está configurado en el servidor).

## Autenticación y organización

| Método | Ruta | Descripción |
|---|---|---|
| POST | `/api/v1/auth/register` | Registro de usuario Puestito (nombre, email, password, teléfono) |
| GET/POST | `/api/v1/organizations` | Listar / crear organizaciones |
| GET/PATCH | `/api/v1/organizations/[id]` | Detalle / actualizar organización |

## Mercados y puestos

| Método | Ruta | Descripción |
|---|---|---|
| GET/POST | `/api/v1/markets` | Listar / crear mercados |
| GET/PATCH | `/api/v1/markets/[id]` | Detalle / editar / suspender mercado |
| GET/POST | `/api/v1/markets/[id]/stalls` | Puestos del mercado / crear puesto |
| GET | `/api/v1/markets/[id]/stalls-map` | Público: puestos con coordenadas, zona, promoción y calificación (para mapa/croquis; pensado para polling) |
| GET/PATCH | `/api/v1/stalls/[id]` | Detalle / editar puesto (`zone`, `latitude`, `longitude`, `promotion`), asignar comerciante. El comerciante solo puede editar `promotion`/`description` de su propio puesto. |
| GET/POST | `/api/v1/stalls/[id]/reviews` | Público: calificaciones y opiniones del puesto (GET resumen+últimas 20, POST `{rating 1-5, comment?, name?, customerId?}`) |

## Catálogo e inventario

| Método | Ruta | Descripción |
|---|---|---|
| GET/POST | `/api/v1/products` | Listar / crear productos (scope por puesto del usuario) |
| GET/PATCH/DELETE | `/api/v1/products/[id]` | Detalle / editar / eliminar producto |
| GET | `/api/v1/products/search?q=&marketId=` | Público: búsqueda de productos entre puestos — precio, `promoPrice`, unidad, calificación del puesto y coordenadas para "Cómo llegar" |
| GET/POST | `/api/v1/inventory` | Existencias / movimientos de inventario (ajustes, mermas) |

## Ventas y pagos

| Método | Ruta | Descripción |
|---|---|---|
| GET/POST | `/api/v1/sales` | Historial / registrar venta (efectivo, QR CoDi o tarjeta Stripe) |
| GET | `/api/v1/sales/[id]` | Detalle de venta con items y pagos |
| POST | `/api/v1/sales/[id]/refund` | Reembolso (auditable; Stripe aún no soportado) |
| POST | `/api/v1/codi/qr` | Generar QR CoDi (dinámico por venta u abierto por puesto) |
| GET | `/api/v1/codi/status` | Estado de un QR/venta (polling del POS) |
| POST | `/api/v1/stripe/checkout` | Crear o recuperar Checkout Stripe para venta pendiente con tarjeta. Body `{ saleId }`; requiere `payment:write` + CSRF |
| GET | `/api/v1/stripe/status?sessionId=` | Consultar estado local Stripe al regresar de Checkout. Alternativa: `?saleId=` |

## Pedidos de marketplace

Pedidos anticipados de clientes (recoger en el puesto). Separados de las ventas POS;
el pago se realiza en el mercado al recoger — no hay cobro en línea.

| Método | Ruta | Descripción |
|---|---|---|
| POST | `/api/v1/orders` | Crear pedido (público). Body: `{ stallId, items: [{productId, quantity}], customerName?, customerPhone?, notes? }`. Valida puesto activo, productos activos y stock disponible; los precios se calculan en servidor. |
| GET | `/api/v1/orders` | Listar pedidos visibles para el principal (`?stallId=`, `?marketId=`, `?status=`). |
| GET | `/api/v1/orders/[id]` | Detalle del pedido. |
| PATCH | `/api/v1/orders/[id]` | Cambiar estado: `PENDING → CONFIRMED/REJECTED`, `CONFIRMED → READY/CANCELLED`, `READY → COMPLETED/CANCELLED`. Requiere `order:write` y scope del puesto/mercado. |

Estados: `PENDING → CONFIRMED → READY → COMPLETED` (o `REJECTED`/`CANCELLED`).

## Clientes, Telegram, avisos y exportaciones

| Método | Ruta | Descripción |
|---|---|---|
| GET/POST | `/api/v1/customers` | Clientes del puesto (`?stallId=`, `?q=`). POST requiere `sale:write` y scope del puesto. |
| GET/POST | `/api/v1/telegram` | Estado de vinculación / generar código de vínculo (10 min) / DELETE desvincula. |
| GET/POST | `/api/v1/markets/[id]/announcements` | Avisos del mercado (POST requiere `market:write`). |
| DELETE | `/api/v1/announcements/[id]` | Eliminar aviso. |
| GET | `/api/v1/exports/[kind]` | CSV: `sales`, `payments`, `orders`, `products`. Filtros `?from=&to=&stallId=`. Scope por permisos. |
| POST | `/api/webhooks/telegram` | Webhook del bot (valida `x-telegram-bot-api-secret-token`). Comandos: `/ventas /caja /inventario /productos /ganancias /reporte /pagos /ayuda`; `/start <code>` vincula la cuenta. |

## Caja

| Método | Ruta | Descripción |
|---|---|---|
| GET/POST | `/api/v1/cash/sessions` | Sesión activa / abrir caja (fondo inicial) |
| POST | `/api/v1/cash/sessions/[id]/close` | Cierre con arqueo y diferencias |
| GET/POST | `/api/v1/cash/movements` | Movimientos manuales (retiros, gastos, ajustes) |

## Chatbot

| Método | Ruta | Descripción |
|---|---|---|
| POST | `/api/v1/chat` | Chatbot híbrido. Body: `{ message, context: "storefront" \| "seller" \| "admin", marketId?, history? }`. Reglas con datos reales primero; NVIDIA NIM (LLM) como fallback si `NVIDIA_API_KEY` está configurada. `storefront` es público (rate limit 25 msg/min por IP); `seller`/`admin` requieren sesión + CSRF (`x-csrf-token`) y scope de puesto/rol. |
| GET | `/api/v1/csrf` | Emite el token CSRF de la sesión actual para requests de escritura. |

## Bancos, analítica y notificaciones

| Método | Ruta | Descripción |
|---|---|---|
| GET/POST | `/api/v1/bank-accounts` | Cuentas bancarias del puesto (CLABE validada, cifrada) |
| GET | `/api/v1/dashboard` | KPIs del vendedor (hoy, CoDi, efectivo, comparativo) |
| GET | `/api/v1/analytics` | Analítica de mercado/admin con filtros |
| GET | `/api/v1/intelligence` | Consultas del asistente comercial (datos reales) |
| GET | `/api/v1/notifications` | Notificaciones del usuario |

## Storefront público (app móvil / compradores)

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/v1/storefront/markets` | Público: mercados ACTIVE con conteo de puestos activos (para el rol CUSTOMER, que no tiene `market:read`). |
| GET | `/api/v1/products/search` | Público: búsqueda de productos (ver Catálogo). |
| GET | `/api/v1/markets/[id]/stalls` | Público: puestos del mercado. |
| GET/POST | `/api/v1/stalls/[id]/reviews` | Público: calificaciones del puesto. |
| POST | `/api/v1/orders` | Público: pedido de recolección (ver Pedidos). |

## Webhooks (sin sesión)

| Método | Ruta | Descripción |
|---|---|---|
| POST | `/api/v1/webhooks/pey` | Webhook PEY. Valida firma Standard Webhooks sobre el body crudo, persiste en inbox antes de procesar, idempotente por `webhook-id`/`transactionId`. |
| POST | `/api/v1/webhooks/stripe` | Webhook Stripe. Verifica `stripe-signature` en el body crudo, persiste eventos idempotentemente y confirma los cobros de Checkout. |

Eventos soportados: `codi.qr.payment_received`, `codi.pn.payment_received`,
`bank.account.updated`. Responde 200 rápido; el procesamiento es síncrono pero
tolerante a reintentos (PEY reintenta ante 5xx).
