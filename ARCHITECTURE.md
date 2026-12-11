# Puestito — Architecture

## 1. Estado actual

Puestito es una plataforma **independiente de Bagisto**. La migración de
Bagisto a la API REST propia está completa (ver `BAGISTO_REMOVAL_PLAN.md` y
`BAGISTO_REMOVAL_REPORT.md`). No existe backend GraphQL ni dependencia de
`NEXT_PUBLIC_BAGISTO_*`.

### Stack

| Capa | Tecnología |
|---|---|
| Framework | Next.js 16 (App Router, Turbopact, Cache Components) |
| UI | React 19, TypeScript strict, Tailwind CSS 4, HeroUI, lucide-react, framer-motion |
| Estado | React hooks / server components (sin Redux ni Apollo) |
| Backend | Next.js Route Handlers `/api/v1/*` + Prisma 6 + Neon PostgreSQL |
| Auth | next-auth v4, Credentials provider `puestito` contra `users` (bcrypt) |
| Storefront | Páginas propias (`/`, `/productos`, `/cart`, `/checkout`, `/cuenta`) + app Flutter |
| Pagos | PEY CoDi (`src/modules/payments/pey/`) + Stripe (POS, PR #1) |

### Decisiones

- **API REST propia como fuente de verdad** para compradores, comerciantes y
  administradores. El storefront web y la app Flutter consumen `/api/v1/store/*`
  (catálogo, carrito, checkout, pedidos, reseñas, direcciones, newsletter,
  contacto) y `/api/v1/*` (ventas, caja, inventario).
- **Precios y totales siempre en servidor** (`src/lib/store/`): stock, cupones,
  descuentos y splits por puesto se calculan en transacciones Prisma; el
  checkout es idempotente por `idempotencyKey`.
- **Carrito**: `StoreCart`/`StoreCartItem` por usuario o `guestToken`
  (`x-guest-token`). Pedidos de invitado se ligan por `guestToken`.
- **Autenticación**: un solo provider `puestito` de next-auth para compradores
  y staff; la app móvil usa Bearer tokens de `/api/v1/auth/*`. Los tokens JWT
  llevan `provider`, `userId`, `roles` y `marketIds`.
- **RBAC** con roles `SUPER_ADMIN, ORGANIZATION_ADMIN, MARKET_ADMIN, MARKET_SUPERVISOR,
  MERCHANT, CASHIER, ANALYST, CUSTOMER` y checks en servidor (`src/lib/authz.ts`). RLS en
  PostgreSQL documentado en DATABASE.md como capa adicional.
- **Pagos**: módulo `src/modules/payments/pey/` con `PeyClient`, `PeyQrService`,
  `PeyBankAccountService`, `PeyWebhookService`, `PaymentReconciliationService` y
  `PeySignatureValidator` (Standard Webhooks). `PAID` solo tras webhook validado; el webhook
  persiste en `webhook_deliveries` antes de procesar y es idempotente por `transactionId`.
  El webhook también concilia `PeyQr.marketplaceOrderId` → `MarketplaceOrder.paymentStatus`.
- **Dinero**: `Decimal(12,2)` en PostgreSQL, nunca float. Fechas en UTC; zona de visualización
  `America/Mexico_City`.
- **Realtime/notificaciones**: polling de la API (compatible con serverless) + cola ligera
  vía tablas (`notifications`, `whatsapp_messages`) procesadas por endpoints idempotentes.
- **PWA**: manifest + service worker propio en `public/` con estrategia cache-first para
  estáticos y fallback offline informativo.
- **IA**: proveedor intercambiable en `src/modules/intelligence/` que traduce preguntas a
  consultas agregadas reales (sin inventar datos).

## 2. Mapa del código

```
src/
  app/
    api/
      auth/[...nextauth]/        # next-auth (provider puestito)
      v1/                        # API REST de Puestito
        auth/                    # register, login, me, refresh, logout
        store/                   # storefront comprador: products, categories,
                                 #   search, markets, stalls, cart, checkout,
                                 #   orders, reviews, favorites, customer,
                                 #   newsletter, contact
        storefront/              # helpers públicos de storefront
        organizations|markets|stalls|merchants|products|inventory/
        sales/ payments/ cash/   # POS, cobros, caja
        codi/qr                  # QR dinámico y permanente
        webhooks/pey             # webhook PEY firmado
        analytics/ reports/
        notifications/ voice/
        whatsapp/ intelligence/
    (checkout)/                  # /checkout (storefront)
    (public)/                    # storefront comprador + /mercados marketplace
    (admin)/                     # panel administración
    (merchant)/                  # panel vendedor mobile-first (/puesto)
    admin/                       # páginas admin
  lib/
    store/                       # lógica de carrito/checkout/precios servidor
    storefront/                  # queries y serialización del storefront web
    prisma.ts auth.ts authz.ts money.ts audit.ts idempotency.ts
    rate-limit.ts errors.ts
  components/
    storefront/                  # UI del comprador (ProductCard, StoreCheckout…)
    layout/                      # navbar/footer compartidos
    puestito/                    # componentes propios (chat, SW, etc.)
  modules/
    payments/pey/                # integración PEY CoDi
    payments/stripe/             # Stripe Checkout para POS
    voice/                       # anuncios Web Speech API
    whatsapp/                    # plantillas + envío (cola)
    intelligence/                # asistente comercial
mobile/                          # App Flutter (paquete `puestito`):
                                 #   comprador REST + merchant POS
prisma/schema.prisma             # modelo multi-tenant completo
prisma/seed.ts                   # Mercado Puestito Central (demo)
docs/                            # DATABASE, API, PAYMENTS, etc.
```

## 3. Flujo de cobro CoDi

1. Vendedor crea venta (`POST /api/v1/sales`) → estado `PENDING_PAYMENT`.
2. `PeyQrService.createForSale` → `POST https://api.pey.mx/codi/qr` con `amount`,
   `concept` ≤40 chars, `numRef` ≤7 dígitos, `metadata` (marketId/stallId/saleId),
   `expiration` ≥360 o 0, `bankAccountId` si el puesto tiene cuenta `ACTIVE`.
3. QR dinámico: `pey_qrs` vincula `codiQrId`↔`saleId`. QR permanente de puesto: `amount=0`,
   cada webhook genera su propia venta/pago.
4. PEY → `POST /api/v1/webhooks/pey`: se verifica `webhook-signature` (Standard Webhooks,
   HMAC con `PEY_WEBHOOK_SECRET`, cuerpo crudo), se persiste en `webhook_deliveries`
   (unique por `transactionId`), se responde 200 y se procesa de forma idempotente:
   `payments` + `payment_events`, marca `sales.status=PAID`, descuenta inventario una sola
   vez, crea `notifications` para voz/push. Si el QR pertenece a un pedido de tienda
   (`marketplaceOrderId`), marca `MarketplaceOrder.paymentStatus=PAID`.

## 4. Escalabilidad

- Datos particionados lógicamente por `organizationId`/`marketId` en todas las consultas de
  negocio; índices compuestos `(marketId, createdAt)` en ventas y pagos.
- `daily_summaries`/`stall_metrics` para analítica agregada sin escanear tablas transaccionales.
- Jobs asíncronos como endpoints invocables (`/api/v1/jobs/*`) compatibles con Vercel Cron.
