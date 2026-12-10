# Puestito — Base de datos (Neon PostgreSQL)

ORM: **Prisma 6** (`prisma/schema.prisma`). Migraciones versionadas en
`prisma/migrations/`. Seed demo: `prisma/seed.mjs`.

## Jerarquía multi-tenant

```
Organization ─┬─ OrganizationMember (roles)
              └─ Market ─┬─ MarketMember (roles)
                          ├─ MarketCategory
                          └─ Stall ─┬─ StallMember
                                     ├─ Merchant ─┬─ BankAccount (CLABE cifrada)
                                     │            ├─ Product / ProductVariant
                                     │            ├─ Inventory / InventoryMovement
                                     │            ├─ CashRegister / CashSession / CashMovement
                                     │            └─ Sale ─ SaleItem / Payment / Refund
                                     └─ PeyQr
```

## Grupos de entidades

- **Identity**: `User`, `Account`/`Session` (NextAuth), `AuditLog`.
- **Tenancy**: `Organization`, `OrganizationMember`, `Market`, `MarketMember`, `MarketCategory`, `Stall`, `StallMember`, `Merchant`, `MerchantBankAccount`.
- **Commerce**: `Product`, `ProductVariant`, `InventoryMovement` (entradas, salidas, mermas, ajustes, ventas).
- **Sales/Payments**: `Sale`, `SaleItem`, `Payment`, `PaymentEvent`, `PeyQr`, `WebhookDelivery`, `SaleRefund`.
- **Cash**: `CashSession`, `CashMovement`, `CashClosing` (arqueo y diferencias).
- **Notifications**: `Notification`, `NotificationPreference`, `PushSubscription`, `TelegramChat`.
- **Analytics**: `DailySummary`, `MarketMetric`, `StallMetric`.
- **Security**: `AuditLog`, `IdempotencyKey`.

## Reglas financieras

- Importes monetarios: `Decimal(12,2)` — nunca flotantes.
- Fechas en UTC; zona de presentación `MARKET_TIMEZONE` (`America/Mexico_City`).
- Estados de pago: `PENDING → PAID` solo por webhook PEY firmado; `FAILED`,
  `REFUNDED`, `EXPIRED`. Pagos simulados: `TEST`/`DEMO`.
- `Sale.status`: `OPEN → PAID → REFUNDED/PARTIALLY_REFUNDED`.
- Inventario se descuenta una sola vez por venta (idempotente por `saleId`).
- Caja: CoDi nunca cuenta como efectivo físico; el corte separa efectivo,
  CoDi, combinados, reembolsos y gastos.

## Índices y restricciones clave

- `Payment.transactionId` único (idempotencia de webhooks).
- `WebhookDelivery.webhookId` único.
- `IdempotencyKey(key)` único por scope.
- Índices en `(stallId, createdAt)`, `(marketId, status)`, `(productId)` para
  dashboards y reportes.
- `SaleItem.productId` nullable para items manuales/sin catálogo.
- `Merchant.userId` → relación directa usuario↔puesto (login del vendedor).

## Seed (Mercado Puestito Central)

1 organización, 1 mercado, 1 admin, 2 supervisores, 5 puestos, 5 comerciantes,
30 productos (frutas, verduras, abarrotes, comida), categorías, ventas demo,
inventarios y cortes. Credenciales demo en `prisma/seed.mjs`
(`admin@puestito.mx / Puestito2024!`, `comercianteN@demo.puestito / Demo2024!`).
