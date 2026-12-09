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
- **Protección contra brute force**: `src/lib/rate-limit.ts` limita intentos
  de login a 5 por cada 15 minutos por email/IP; después se bloquea por 15 min.
- **Cookies seguras**: `httpOnly`, `secure` en producción, `sameSite=lax`,
  nombre `__Secure-next-auth.session-token` en prod.
- **Duración de sesión**: 30 días con renovación automática.

## Headers de seguridad

Configurados en `src/utils/constants.ts` y `src/middleware.ts`:

- **CSP mejorada**: `default-src 'self'`, dominios específicos para imágenes
  (CARTO, OpenStreetMap), `upgrade-insecure-requests`, `frame-ancestors 'none'`.
- **HSTS**: `max-age=31536000; includeSubDomains; preload` (HTTPS obligatorio).
- **X-Frame-Options**: `DENY` (previene clickjacking).
- **X-Content-Type-Options**: `nosniff` (previene MIME sniffing).
- **X-XSS-Protection**: `1; mode=block`.
- **Permissions-Policy**: deshabilita cámara, micrófono, geolocation no solicitados.
- **COOP/COOP/COEP**: `same-origin` para aislar el origen.
- **Referrer-Policy**: `strict-origin-when-cross-origin`.

## Rate limiting

- **Middleware `src/middleware.ts`**: rate limiting en memoria (100 req/min general,
  10 req/min para endpoints sensibles).
- Endpoints sensibles: `/api/auth`, `/api/v1/auth`, `/api/v1/payments`,
  `/api/v1/cash`, `/api/v1/webhooks`.
- Para producción: migrar a Redis/Upstash con `redis-rate-limit`.

## Validación de inputs

- **Zod**: todos los bodies de API se validan con schemas estrictos
  (`src/lib/api.ts → parseBody`).
- **Content-Type**: se verifica que sea `application/json` en POST/PUT/PATCH.
- **Sanitización**: `sanitizeString` y `sanitizeObject` eliminan caracteres
  de control y limitan longitud a 10,000 caracteres.
- **Límites de tamaño**: `bodySizeLimit: "1mb"` en `next.config.ts`.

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

## Cumplimiento

- Aviso de privacidad y consentimientos (WhatsApp, voz) previstos en el modelo
  (`NotificationPreference`, `consent` en registro).
- Retención: los `WebhookDelivery` y `AuditLog` son append-only.
- Secrets solo en variables de entorno server-side; `.env` en `.gitignore`.
- `NEXTAUTH_SECRET` debe generarse con `openssl rand -base64 32`.
- Responsabilidades documentadas: Puestito (plataforma), PEY (procesamiento
  CoDi/SPEI), comerciantes (datos de su puesto y cumplimiento fiscal propio).

## Recomendaciones de despliegue

- Usar HTTPS en todos los entornos (HSTS preload requiere HTTPS válido).
- Configurar firewall de red para limitar acceso a APIs administrativas.
- Rotar `NEXTAUTH_SECRET` y `ENCRYPTION_KEY` periódicamente.
- Usar secretos gestionados (Vercel env vars, AWS Secrets Manager, etc.).
- Implementar monitoreo de intentos de login fallidos.
- Configurar backups automatizados de la base de datos con encriptación.
- Usar observabilidad (Sentry) para detectar anomalías de seguridad.
