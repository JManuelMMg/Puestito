# BAGISTO_REMOVAL_REPORT — Migración total Bagisto → Puestito

**Estado: COMPLETADA.** Puestito es una plataforma independiente de Bagisto.
Web (Next.js) y móvil (Flutter) comparten la misma API REST `/api/v1/*` y las
mismas reglas de negocio sobre Neon/PostgreSQL + Prisma.

## Resumen por fase

| Fase | Resultado |
|---|---|
| 1. Auditoría | `BAGISTO_REMOVAL_PLAN.md` — 37 archivos web + ~52 dart dependientes |
| 2. Modelo de datos | Modelos `StoreCart`, `StoreCartItem`, `StoreAddress`, `ProductReview`, cupones, campos comprador en `MarketplaceOrder`, `PeyQr.marketplaceOrderId`, `guestToken` |
| 3. API REST tienda | ~25 endpoints `/api/v1/store/*` (catálogo, carrito, checkout, pedidos, reseñas, favoritos, cliente, newsletter, contacto) |
| 4. Reglas de negocio | Precios/stock/cupones 100% en servidor, totales en `Decimal`, un pedido por puesto, cupones prorrateados, idempotencia por `idempotencyKey` |
| 5. Pagos | Checkout integra PAY_AT_STALL y PEY/CoDi (QR por pedido); webhook PEY concilia `marketplaceOrderId` → `paymentStatus=PAID`; Stripe POS intacto (PR #1) |
| 6. Frontend web | Storefront propio: `/`, `/productos`, `/categorias`, `/ofertas`, `/search`, `/producto/[id]`, `/cart`, `/checkout`, `/ingresar`, `/registrarse`, `/cuenta`, `/mercados` |
| 7. Flutter | `graphql_flutter` eliminado; todos los repositorios del comprador sobre REST (`StoreApi`/Dio); paquete renombrado `puestito`; `applicationId com.puestito.app` |
| 8. Eliminación | `src/app/api/graphql`, `src/graphql`, `src/utils/bagisto`, Apollo, Redux, tema Bagisto, vars `NEXT_PUBLIC_BAGISTO_*`, deps `graphql`/`@apollo/client`/`@reduxjs/toolkit`/`react-redux` — **255 archivos, −23k líneas** |
| 9. Pruebas | `tsc` limpio, `next build` OK (0 rutas Bagisto), `flutter analyze` 0 errores, 335 tests Flutter verdes, E2E API verificado |

## Commits principales

- `d25999a` API REST de tienda (Fases 2-5)
- `b227f03` Storefront web (Fase 6)
- `4ebdc5c` Cuenta de comprador web
- redirects legacy + navbar/footer REST
- `7d36146`, `c9140c5` Flutter cart/wishlist/account → REST
- `e98800f` Flutter checkout → REST
- `5b03428` Flutter: elimina `graphql_flutter`, renombra a `puestito`
- `d752a29` Web: eliminación definitiva de Bagisto
- `dc63cf1` Fix filtro de precio en `/store/products`

## Verificación E2E realizada

- `GET /api/v1/store/products` → 36 productos (bug de filtro `minPrice` corregido)
- Carrito invitado (`x-guest-token`) → agregar item → `GET /cart`
- `POST /checkout/preview` → totales por puesto correctos
- `POST /checkout` PAY_AT_STALL → pedido `P-000003`, replay idempotente
- `GET /store/orders`, cancelación por guestToken
- Web: todas las páginas 200; `/account`, `/customer/*`, `/product/*`,
  `/compare`, `/success` → 307 a rutas nuevas
- `next build` producción: árbol de rutas sin `/api/graphql` ni páginas viejas

## Estado final de referencias Bagisto

- **Código**: cero referencias funcionales. `src/types/types.ts` conserva
  nombres de tipos `Bagisto*` (tipos muertos, solo 3 consumidores usan tipos
  genéricos del archivo).
- **Docs**: README, ARCHITECTURE, ENVIRONMENT, DEPLOYMENT, CONTRIBUTING,
  SECURITY, MOBILE_ARCHITECTURE, MOBILE_DEPLOYMENT actualizados.
  `MOBILE_MIGRATION_PLAN.md` marcado como histórico.
- **Mobile**: `pubspec name: puestito`, `applicationId com.puestito.app`,
  bundle iOS propio; quedan menciones históricas en `CHANGELOG.md`/docs
  upstream y assets de iconos heredados (pendiente reemplazo visual).
- **Dependencias**: ML Kit (`google_mlkit_*`) arrastra `firebase-messaging`
  como transitivo en Android — no es integración propia; si se requiere
  binario 100% libre de Firebase hay que excluirlo en Gradle (rompe la
  descarga de modelos ML Kit).

## Pendientes conocidos (no bloqueantes)

1. Iconos/splash de marca Puestito en `mobile/` (assets heredados).
2. Funciones stub del comprador en `AccountRepository` (devoluciones,
   facturas, envíos, EU withdrawal, compare) — sin equivalente REST aún.
3. Secciones CMS del home (`fetchSections` devuelve `[]` — no hay endpoint
   de contenido editable).
4. `DeviceToken`/tabla ya dropeada vía migración (verificar `migrate deploy`
   en Neon).
5. Publicación en stores: `com.puestito.app` es identificador nuevo — si la
   app ya estaba publicada con el ID anterior, se necesita estrategia de
   continuidad (cambio de applicationId = app nueva en stores).
