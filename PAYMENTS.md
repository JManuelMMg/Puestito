# Puestito — Integración PEY / CoDi

Documentación oficial: https://docs.pey.mx · API: `https://api.pey.mx`

## Módulo

`src/modules/payments/pey/` — aislado de la UI:

- `client.ts` — `PeyClient`: HTTP con `Authorization: Bearer`, manejo de errores PEY.
- `qr.ts` — `PeyQrService`: `POST /codi/qr` y consulta de estado.
- `bank-account.ts` — `PeyBankAccountService`: `POST /bank-account` (alta de CLABE por puesto).
- `signature.ts` — `PeySignatureValidator`: Standard Webhooks (`webhook-signature`, `webhook-id`, `webhook-timestamp`), compara HMAC sin timing attacks.
- `types.ts` — Contratos OpenAPI de PEY.

`src/modules/payments/service.ts` — lógica de dominio: creación de cobros con
idempotencia, inbox de webhooks, conciliación, marcado `PAID` **solo** tras
confirmación válida de PEY.

## Generación de QR (`POST /api/v1/codi/qr`)

Body: `{ saleId? | stallId, amount?, concept?, numRef?, expiration?, permanent? }`

Reglas PEY aplicadas:

- `amount`: número ≥ 0 (0 = importe abierto, solo QR permanente por puesto).
- `concept`: máx. 40 caracteres.
- `expiration`: 0 o ≥ 360 segundos.
- `numRef`: 1–7 dígitos.
- `metadata`: hasta 50 pares escalares (`marketId`, `stallId`, `saleId`).

**QR dinámico** (por venta): referencia única, asociado a `saleId`. **QR
permanente** (importe abierto): asociado al puesto, NUNCA a una sola venta;
cada `payment_received` crea su propio Payment + movimiento comercial.

## Webhook (`POST /api/v1/webhooks/pey`)

1. Se lee el body **crudo** (`request.text()`) — nunca re-serializar antes de verificar.
2. `PeySignatureValidator` valida `webhook-signature` (estándar Standard Webhooks) con `PEY_WEBHOOK_SECRET` (`whsec_...`).
3. El evento se persiste en `WebhookDelivery` (idempotente por `webhook-id`) **antes** de procesar.
4. `codi.qr.payment_received`: localiza el QR por `codiQrId`, crea `Payment` con `transactionId` único, marca la venta `PAID`, descuenta inventario una sola vez, registra movimiento de caja si la sesión está abierta, genera notificación + anuncio de voz.
5. Duplicados por `transactionId`/`webhook-id` se ignoran (200 OK sin reprocesar).

## Cuentas bancarias

`POST /api/v1/bank-accounts` registra la CLABE destino del puesto
(validación de 18 dígitos + dígito verificador) y puede darla de alta en PEY
(`PeyBankAccountService`) cuando `PEY_API_KEY` está configurada. Estados del
puesto: `BANK_VALIDATION_PENDING` → `ACTIVE` / `BANK_VALIDATION_ERROR`.

**Importante (modelo PEY):** las cobros de terceros requieren el esquema
contractual de plataformas/comercios indirectos de PEY. No usar cuenta
concentradora. Sin `PEY_API_KEY` todo opera en modo demo.

## Modo demo

Sin credenciales PEY, `/api/v1/codi/qr` devuelve un QR local con `qrString`
marcado `DEMO` y `demo: true`. El estado de pago se simula con
`/api/v1/codi/status?demoConfirm=1` **solo en desarrollo/demo**, quedando
registrado como `TEST` — nunca como confirmación bancaria real.

## Stripe Checkout (POS)

El POS cobra con tarjeta mediante Stripe Checkout alojado. El servidor crea una
venta `PENDING_PAYMENT` y una sesión Stripe usando `STRIPE_SECRET_KEY`; el
navegador recibe únicamente la URL de Checkout. `/api/v1/webhooks/stripe`
valida la firma con `STRIPE_WEBHOOK_SECRET`, persiste los eventos
idempotentemente y marca la venta `PAID`/descuenta inventario solo después de
verificar importe, moneda, venta y sesión. El redirect nunca confirma el pago.

Los reembolsos Stripe no están habilitados en la API de Puestito todavía; la
ruta de reembolso responde explícitamente con error para no registrar como
reembolsado un cargo que sigue activo en Stripe.
