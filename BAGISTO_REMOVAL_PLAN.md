# BAGISTO_REMOVAL_PLAN — Migración total de Bagisto a Puestito

Estado: FASE 1 (auditoría) completada. Este documento es la fuente de verdad
del plan; se actualiza conforme avanza la migración (ver también
BAGISTO_REMOVAL_REPORT.md al final).

---

## 1. Auditoría de dependencias Bagisto

### 1.1 Backend web (Next.js) — storefront comprador

| Pieza | Ruta | Rol |
|---|---|---|
| Proxy GraphQL | `src/app/api/graphql/route.ts` (163 líneas) | Reenvía queries/mutations del storefront a Bagisto; importa ~38 operaciones de `@/graphql` |
| Cliente Bagisto | `src/utils/bagisto/index.ts` (1197 líneas) | `bagistoFetch`, `bagistoFetchNoSession`, helpers de auth/sesión |
| Documentos GraphQL | `src/graphql/{cart,catalog,checkout,customer,theme,types,index.ts}` | Todas las operaciones GQL del storefront |
| Cliente Apollo | `src/lib/apollo-client.ts`, `src/lib/cached-graphql.ts`, `src/lib/graphql-fetch.ts` | Infraestructura GraphQL |
| Sesión/auth | `src/providers/SessionSync.tsx`, `src/utils/auth.ts`, `src/utils/actions.ts`, `src/store/slices/user-slice.ts` | NextAuth + sincronización de sesión Bagisto |
| Páginas afectadas (37 archivos) | `src/app/(public)/**` (account, cart, checkout, product, search, categories, customer, compare, wishlist, reviews), `src/components/**`, `src/proxy.ts`, `src/types/types.ts`, `src/utils/{constants,metadata,hooks/useCheckout,type-guards}.ts` | UI del comprador |

### 1.2 App móvil (Flutter) — lado comprador

| Pieza | Ruta | Rol |
|---|---|---|
| Cliente GraphQL | `lib/core/graphql/graphql_client.dart` + `account_queries.dart`, `auth_mutations.dart`, `checkout_queries.dart`, `eu_withdrawal_queries.dart`, `queries.dart`, `returns_queries.dart` | Todo el transporte del comprador |
| Config endpoints | `lib/core/constants/api_constants.dart` | `API_BASE`/`STOREFRONT_KEY` dart-defines → `bagistoEndpoint` |
| Features comprador | `lib/features/{account,auth,cart,category,checkout,home,product,search,splash}` | ~52 archivos importan graphql |
| Modelos REST auxiliares | `account_models.dart`, `returns_models.dart`, `downloadable_products_page.dart` | Usan `bagistoEndpoint` solo para derivar `_baseUrl` de descargas |

**No se toca**: `lib/features/merchant/**` (11 archivos usan `PuestitoApi` →
`/api/v1` REST propio), `lib/core/api/**`, POS, inventario, caja.

### 1.3 Dependencias de paquetes

- `package.json`: `graphql@^17`, `@apollo/client@^4`, `next-auth@^4` (NextAuth se conserva: es la sesión web, no Bagisto).
- `mobile/pubspec.yaml`: `graphql_flutter@^5.2.0-beta.7`, `graphql@^5.2.0-beta.7`.
- Indirecta: `google_mlkit_*` → `linkfirebase` (Firebase, ya documentado; no es Bagisto pero se lista en la limpieza final).

### 1.4 Variables de entorno

- `NEXT_PUBLIC_BAGISTO_ENDPOINT` (vacía → storefront en modo degradado)
- `NEXT_PUBLIC_BAGISTO_STOREFRONT_KEY` (vacía)
- Móvil: `API_BASE` (default `https://your-bagisto-domain.com/graphql`), `STOREFRONT_KEY`

### 1.5 Backend propio existente (`/api/v1`) — base de la migración

Auth pública (`register`, `login`, `logout`, `me`, `refresh` → `User` +
`PuestitoSession`), `orders` público (crea `MarketplaceOrder` por puesto,
recolección), `codi/qr` + `codi/status` (PEY CoDi, ligado a `saleId`),
`products`, `inventory`, `sales`, `cash`, `customers`, `markets`, `stalls`,
`organizations`, `analytics`, `notifications`, `exports`, `intelligence`,
`stripe`, `webhooks`, `storefront/markets`, `csrf`, `chat`, `telegram`, `tts`.

### 1.6 Modelo de datos actual (Prisma) — reutilizable

- `Product` (+`ProductVariant`, `Inventory`, `InventoryMovement`) — precio, `promoPrice`, `costPrice`, `trackStock`, `stockMin`, `unit`, `status`.
- `MarketCategory` — categorías por mercado/puesto.
- `MarketplaceOrder` + `MarketplaceOrderItem` — **por puesto** (ideal para separar pedidos por vendedor); estados `PENDING→CONFIRMED→READY→COMPLETED` / `CANCELLED`/`REJECTED`.
- `Customer` — cliente POS por puesto (NO es el comprador web; no se reutiliza para cuentas).
- `StallReview` — reseñas de puesto (no de producto).
- `User` + `PuestitoSession` + rol `CUSTOMER` — base para compradores registrados.
- `Sale`/`SaleItem`/`Payment`/`PeyQr`/`PeyAccount` — ventas POS y pagos CoDi existentes.

### 1.7 Brechas detectadas (a cubrir en Fase 2)

1. **Carrito**: no existe modelo (Bagisto lo guardaba en su backend).
2. **Direcciones de comprador**: no existe modelo.
3. **Reseñas de producto**: solo hay reseñas de puesto.
4. **Cupones**: no existe modelo; `promoPrice` cubre promos automáticas.
5. **Checkout multi-puesto**: `MarketplaceOrder` es por puesto → un carrito se divide en N pedidos (uno por `stallId`), en una transacción.
6. **Invitado (guest)**: Bagisto permitía checkout sin cuenta → carrito con `guestToken` firmado.
7. **Pedido con pago**: `MarketplaceOrder` no tiene vínculo a pago CoDi → se agrega `paymentStatus`/referencia o se crea `Payment` ligado.

---

## 2. Diseño del modelo de datos (FASE 2)

Nuevos modelos (migración aditiva, sin tocar datos existentes):

```prisma
model StoreCart {
  id         String   @id @default(cuid())
  userId     String?              // comprador registrado
  user       User?    @relation(fields:[userId], references:[id], onDelete: Cascade)
  guestToken String?  @unique     // carrito de invitado
  couponCode String?
  createdAt/updatedAt
  items      StoreCartItem[]
  @@index([userId])
}

model StoreCartItem {
  id, cartId→StoreCart (cascade), productId→Product, variantId→ProductVariant?,
  quantity Decimal, unitPriceSnapshot Decimal (referencia; precio real siempre del server)
}

model StoreAddress {
  id, userId→User, label, recipientName, phone, line1, line2?, city, state?,
  postalCode, country, isDefault, createdAt/updatedAt
}

model ProductReview {
  id, productId→Product, userId→User?, authorName?, rating 1-5, comment?,
  createdAt, @@index([productId, createdAt])
}

model Coupon {
  id, code @unique, kind PERCENT|FIXED, value Decimal, minSubtotal Decimal?,
  active, startsAt?, expiresAt?, usageLimit?, usedCount, stallId? (alcance)
}
```

Cambios menores:
- `MarketplaceOrder`: + `customerUserId String?` (comprador), `customerEmail`, `addressId?`, `paymentStatus` (`UNPAID|PENDING|PAID|REFUNDED`), `paymentRef` (p. ej. PeyQr id), `couponCode?`, `discount Decimal @default(0)`.
- `Product`: sin cambios (precio/promo ya existen).

Reglas: precios/descuentos/totales **solo en servidor** (`src/lib/money.ts` Decimal);
transacciones `prisma.$transaction` en checkout; idempotencia con `IdempotencyKey`
existente + constraint único en número de pedido.

---

## 3. API propia `/api/v1/store/*` (FASES 3-5)

Prefijo `src/app/api/v1/store/…`. Auth: Bearer `PuestitoSession` (login público
`/api/v1/auth/*`) para perfil/carrito persistente; invitado vía `guestToken`.
CSRF solo en mutaciones con sesión web (móvil usa Bearer — misma regla actual).

### Catálogo (público)
- `GET /store/products` — filtros: `q`, `categoryId`, `stallId`, `marketId`, `sort`, `page`, `take`; devuelve `price/promoPrice`, `imageUrl`, `stall{name}`, `inventory` resumido.
- `GET /store/products/[id]` — detalle + variantes + reviews agregadas + stall/market.
- `GET /store/categories` — `MarketCategory` activas con conteo de productos.
- `GET /store/search` — texto sobre name/description/sku (y opcionalmente ML del lado cliente).
- `GET /store/markets`, `GET /store/markets/[id]/stalls` — ya existe `/storefront/markets`; se unifica bajo `/store/`.

### Carrito
- `GET /store/cart` — items + totales calculados en server (price/promo vigentes).
- `POST /store/cart/items` `{productId, variantId?, quantity}` — upsert, valida stock.
- `PATCH /store/cart/items/[id]` `{quantity}` — 0 = elimina.
- `DELETE /store/cart/items/[id]`.
- `POST /store/cart/coupon` `{code}` / `DELETE` — valida `Coupon`.

### Cliente
- `GET/PATCH /store/customer/profile` — `User` (name, phone).
- `GET/POST /store/customer/addresses`, `PATCH/DELETE /store/customer/addresses/[id]`.

### Checkout (transacción)
- `POST /store/checkout/preview` — totales, stock, cupones, reparto por puesto (sin escribir).
- `POST /store/checkout` `{addressId?, paymentMethod: "PAY_AT_STALL"|"CODI", items snapshot?}` —
  en `$transaction`: valida stock → descuenta `Inventory` → crea 1 `MarketplaceOrder`
  por `stallId` (folio `P-…`) con `paymentStatus` → vacía carrito → devuelve orders.
  Idempotente por `Idempotency-Key` header.

### Pedidos
- `GET /store/orders` — pedidos del `userId` (o guestToken).
- `GET /store/orders/[id]` — detalle (solo si es del comprador o público con folio+phone).
- `POST /store/orders/[id]/cancel` — solo `PENDING`, mismo dueño.

### Reseñas
- `GET /store/products/[id]/reviews` — paginadas.
- `POST /store/products/[id]/reviews` `{rating, comment}` — requiere compra del producto (`MarketplaceOrderItem` en orden COMPLETED del usuario) o cualquier usuario autenticado (decisión: autenticado, flag `verified` si compró).

### Pagos (FASE 5)
- Reutilizar `modules/payments/pey` + `/api/v1/codi/*`: para pago CoDi el checkout crea
  `PeyQr` dinámico ligado a la orden (`paymentRef`) — el webhook PEY ya valida y marca;
  el pedido pasa a `paymentStatus=PAID` solo desde el webhook (nunca desde el cliente).
- `POST /store/orders/[id]/codi` → genera QR para el total de la orden.
- `GET /store/orders/[id]/payment-status` → consulta estado (server-side).

---

## 4. Reglas de negocio (FASE 4) — checklist

- [x] Existencias: `Inventory.quantity - reserved >= qty` dentro de la transacción; `trackStock=false` omite validación.
- [x] Precios siempre del servidor (`promoPrice ?? price`, variantes).
- [x] Cupones validados server-side (vigencia, mínimo, límite de uso, incremento atómico de `usedCount`).
- [x] Totales en `Decimal`/`src/lib/money.ts` — nunca floats.
- [x] Pedidos separados por puesto (`MarketplaceOrder.stallId`).
- [x] Idempotencia: header `Idempotency-Key` → `IdempotencyKey` existente.
- [x] Sin compras duplicadas: carrito se vacía en la misma transacción; unique folio.
- [x] Confirmación de pago solo vía webhook PEY/Stripe server-side.

---

## 5. Migración frontends

### Next.js (FASE 6)
- Nuevo `src/lib/store/api.ts`: cliente tipado fetch a `/api/v1/store/*`.
- Reemplazo gradual por página: account (profile/addresses/orders/reviews/wishlist),
  cart, checkout, product (reviews), search, categories, home.
- Wishlist: `Product.isFavorite` ya existe pero es global — se agrega
  `WishlistItem` por usuario? Decisión: endpoint `/store/wishlist` con tabla ligera
  `UserFavorite {userId, productId}` (añadir en Fase 2 si se confirma uso real).
- Sesión: NextAuth sigue; el storefront usa Bearer session de `/api/v1/auth`
  o las cookies existentes — se unifica con `getAuthToken`/`PuestitoSession`.

### Flutter (FASE 7)
- `PuestitoApi` ya existe (Dio + secure storage + CSRF) — extender con métodos store.
- Repositorios comprador nuevos sobre REST: `store_catalog_repository`,
  `store_cart_repository`, `store_checkout_repository`, `store_account_repository`.
- Migrar features: home, category, product, search, cart, checkout, account, auth.
- Modelos: nuevos DTOs REST (reemplazan los ~40 modelos GraphQL).
- Renombres: `pubspec.yaml` → `puestito`, `applicationId` → `app.puestito.mobile`
  (verificar Play Console antes; si no está publicada, cambiar sin drama),
  iOS bundle id igual criterio, nombre "Puestito" (ya hecho en UI).

---

## 6. Eliminación (FASE 8) — solo tras verificar

- `src/app/api/graphql/`, `src/utils/bagisto/`, `src/graphql/`,
  `src/lib/{apollo-client,cached-graphql,graphql-fetch}.ts`,
  `SessionSync` (la parte Bagisto), helpers `src/utils/auth.ts` de sesión Bagisto.
- `package.json`: `graphql`, `@apollo/client`.
- `mobile/`: `lib/core/graphql/`, `graphql_flutter`, `graphql`, `api_constants` bagisto,
  features comprador reescritos, `pubspec name: puestito`, IDs.
- `.env.example`: `NEXT_PUBLIC_BAGISTO_*`, `API_BASE`/`STOREFRONT_KEY` docs.
- `google_mlkit` → `linkfirebase` (Firebase transitivo): evaluar exclusión Gradle
  o aceptar (no es Bagisto; decisión separada).
- Docs: README, ARCHITECTURE, API.md, MOBILE_*.md.

---

## 7. Pruebas (FASE 9)

- `tsc --noEmit`, `next build`, `flutter analyze`, `flutter test`.
- E2E manual: registro → catálogo → carrito → checkout → pedido → cancelación →
  pago CoDi (webhook) → reseña → POS ve el pedido.
- Smoke APK release.

## 8. Riesgos

1. **Volumen**: ~37 archivos web + ~52 dart del comprador — la migración es grande;
   se hace por feature con la API REST como contrato estable.
2. **Sesiones duales**: web usa NextAuth cookies + Bagisto session; móvil usa
   Bearer. La API store acepta ambos (Bearer prioritario) para no romper la web.
3. **Datos**: no hay datos Bagisto que migrar (backend propio vacío de catálogo
   real); solo schema aditivo.
4. **Carrito invitado**: scope inicial = usuario registrado + guestToken opaco.
5. **IDs de app**: `com.webkul.bagisto.mobikul` → cambiar solo si no hay build
   publicada en Play Console (verificar con el usuario antes).
