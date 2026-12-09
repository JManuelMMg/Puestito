# Puestito — Architecture

## 1. Auditoría del repositorio base (FASE 1)

El repositorio `bagisto/nextjs-commerce` fue restaurado en este workspace (el working tree
estaba vacío; `git checkout -- .` recuperó el contenido de `main`).

### Stack encontrado

| Capa | Tecnología |
|---|---|
| Framework | Next.js 16 (App Router, Turbopack, Cache Components / `experimental.useCache`) |
| UI | React 19, TypeScript strict, Tailwind CSS 4, HeroUI (`@heroui/react`), lucide-react, framer-motion |
| Estado | Redux Toolkit (carrito, usuario), Apollo Client 4 |
| Backend e-commerce | Bagisto headless vía GraphQL (`/api/graphql` proxy + `NEXT_PUBLIC_BAGISTO_ENDPOINT`) |
| Auth | next-auth v4, Credentials provider contra `createCustomerLogin` de Bagisto |
| Sesiones/caché | JWT (30 días), ISR + Apollo cache policies |

### Decisiones

- **Bagisto GraphQL se conserva** para el storefront del comprador (catálogo, carrito,
  checkout). Las llamadas a Bagisto toleran endpoint no configurado: el storefront muestra
  estados vacíos y no rompe si `NEXT_PUBLIC_BAGISTO_ENDPOINT` no está definido.
- **Backend propio de Puestito** en Next.js Route Handlers + Prisma + Neon PostgreSQL
  (`src/modules/`, `src/lib/prisma.ts`, `prisma/schema.prisma`). No se ejecuta Laravel:
  Bagisto backend, si se usa, se despliega aparte (fuera de Vercel).
- **Autenticación**: se conserva next-auth y se agrega un segundo Credentials provider
  `puestito` que autentica contra la tabla `users` de Neon (bcrypt). Los tokens JWT llevan
  `provider`, `userId`, `roles` y `marketIds`. El provider original de Bagisto queda intacto.
- **RBAC** con roles `SUPER_ADMIN, ORGANIZATION_ADMIN, MARKET_ADMIN, MARKET_SUPER­VISOR,
  MERCHANT, CASHIER, ANALYST, CUSTOMER` y checks en servidor (`src/lib/authz.ts`). RLS en
  PostgreSQL documentado en DATABASE.md como capa adicional.
- **Pagos**: módulo `src/modules/payments/pey/` con `PeyClient`, `PeyQrService`,
  `PeyBankAccountService`, `PeyWebhookService`, `PaymentReconciliationService` y
  `PeySignatureValidator` (Standard Webhooks). `PAID` solo tras webhook validado; el webhook
  persiste en `webhook_deliveries` antes de procesar y es idempotente por `transactionId`.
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
      auth/[...nextauth]/        # next-auth (Bagisto customer + Puestito staff)
      graphql/                   # proxy GraphQL Bagisto (existente)
      v1/                        # API REST de Puestito
        auth/                    # register, login helpers, invitations
        organizations|markets|stalls|merchants|products|inventory/
        sales/ payments/ cash/   # POS, cobros, caja
        codi/qr                  # QR dinámico y permanente
        webhooks/pey             # webhook PEY firmado
        analytics/ reports/
        notifications/ voice/
        whatsapp/ intelligence/
    (admin)/                     # panel administración (sidebar SaaS)
    (merchant)/                  # panel vendedor mobile-first
    (public)/                    # storefront Bagisto + /mercados marketplace
  modules/
    payments/pey/                # integración PEY CoDi
    voice/                       # anuncios Web Speech API
    whatsapp/                    # plantillas + envío (cola)
    intelligence/                # asistente comercial
  lib/
    prisma.ts auth.ts authz.ts money.ts audit.ts idempotency.ts
    rate-limit.ts errors.ts
  components/ui/                 # shadcn-style + reutiliza HeroUI existentes
prisma/schema.prisma             # modelo multi-tenant completo
prisma/seed.ts                   # Mercado Puestito Central (demo)
docs/                            # DATABASE, API, PAYMENTS, PEY_INTEGRATION, etc.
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
   vez, crea `notifications` para voz/push.

## 4. Escalabilidad

- Datos particionados lógicamente por `organizationId`/`marketId` en todas las consultas de
  negocio; índices compuestos `(marketId, createdAt)` en ventas y pagos.
- `daily_summaries`/`stall_metrics` para analítica agregada sin escanear tablas transaccionales.
- Jobs asíncronos como endpoints invocables (`/api/v1/jobs/*`) compatibles con Vercel Cron.
