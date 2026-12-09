# Puestito — Seguridad

## Autenticación y autorización

- NextAuth v4 (credentials) extendido: usuarios Puestito (staff/mercado) en
  Neon/Prisma con bcrypt; se conserva el login de clientes Bagisto.
- RBAC en `src/lib/authz.ts`: roles `SUPER_ADMIN`, `ORGANIZATION_ADMIN`,
  `MARKET_ADMIN`, `MARKET_SUPERVISOR`, `MERCHANT`, `CASHIER`, `ANALYST`,
  `CUSTOMER` con permisos por recurso/acción.
- Toda ruta `/api/v1/*` verifica sesión **y** permiso en backend; el scope de
  datos se filtra por organización/mercado del usuario (los merchants solo ven
  su puesto).
- Contraseñas: bcrypt (cost 10+). Nunca se guardan ni se loguean secretos.

## Webhooks

- Firma Standard Webhooks validada sobre el body crudo antes de cualquier
  procesamiento; eventos sin firma válida se rechazan (401).
- Idempotencia por `webhook-id` (inbox `WebhookDelivery`) y `transactionId`
  (Payment). Reintentos de PEY no duplican ventas ni pagos.

## Datos financieros

- Importes en `Decimal` (Prisma) — nunca flotantes para dinero.
- CLABE cifrada en reposo (`src/lib/crypto.ts`, AES-256-GCM con
  `ENCRYPTION_KEY`/`NEXTAUTH_SECRET`); solo se descifra en contexto autorizado.
- `PAID` únicamente tras confirmación firmada de PEY. Los pagos demo llevan
  marca `TEST`/`DEMO`.
- Auditoría: `AuditLog` en acciones sensibles (cierres de caja, reembolsos,
  cambios de permisos, movimientos manuales de caja).
- Idempotency keys en `IdempotencyKey` para operaciones de venta/cobro.

## Validación y rate limiting

- Todos los bodies se validan con Zod (`src/lib/api.ts → parseBody`).
- Rate limiting en endpoints sensibles (login, QR, webhooks).
- Cookies de sesión: `httpOnly`, `secure` en producción, `sameSite=lax`.

## Cumplimiento

- Aviso de privacidad y consentimientos (WhatsApp, voz) previstos en el modelo
  (`NotificationPreference`, `consent` en registro).
- Retención: los `WebhookDelivery` y `AuditLog` son append-only.
- Secrets solo en variables de entorno server-side; `.env` en `.gitignore`.
- Responsabilidades documentadas: Puestito (plataforma), PEY (procesamiento
  CoDi/SPEI), comerciantes (datos de su puesto y cumplimiento fiscal propio).
