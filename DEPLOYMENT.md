# Puestito — Despliegue (Vercel + Neon)

## Prerrequisitos

- Repo en GitHub (propio; el remote `origin` apunta al upstream de Bagisto —
  cambiarlo o hacer fork antes de conectar Vercel).
- Proyecto Neon PostgreSQL (región sugerida `aws-us-east-1` o la más cercana a
  los mercados objetivo).
- Credenciales PEY cuando se active CoDi real (ver PAYMENTS.md).

## Neon

1. Crear proyecto `puestito` en Neon (región adecuada).
2. Crear la base de datos de aplicación (`puestito_app`) o usar `neondb`.
3. Copiar dos cadenas de conexión:
   - **Pooled** (host con `-pooler`) → `DATABASE_URL`.
   - **Directa** → `DIRECT_URL`.
4. Migraciones (local o CI, nunca destructivas en producción sin revisión):

```bash
DATABASE_URL="$DIRECT_URL" npx prisma migrate deploy
DATABASE_URL="$DIRECT_URL" node prisma/seed.mjs   # opcional, datos demo
```

5. Para entornos de desarrollo usar **Neon branches** en lugar de la misma BD.

## Vercel

1. Importar el repo GitHub en Vercel → proyecto `puestito`.
2. Framework: Next.js (auto-detectado). Node 20+.
3. Environment variables (Production + Preview):

```
DATABASE_URL=<neon pooled>
DIRECT_URL=<neon directa>
NEXTAUTH_URL=https://<tu-dominio>.vercel.app
NEXTAUTH_SECRET=<openssl rand -base64 32>
NEXT_PUBLIC_APP_URL=https://<tu-dominio>.vercel.app
NEXT_PUBLIC_BAGISTO_ENDPOINT=<url bagisto o vacío>
PEY_API_BASE_URL=https://api.pey.mx
PEY_API_KEY=            # vacío = modo demo
PEY_WEBHOOK_SECRET=     # whsec_... del portal PEY
SENTRY_DSN=             # opcional
```

4. Deploy: push a `main` → Production; PRs → Preview deployments.
5. Dominio: asignar en Project → Domains; actualizar `NEXTAUTH_URL` y
   `NEXT_PUBLIC_APP_URL`.
6. Webhook PEY: registrar `https://<dominio>/api/v1/webhooks/pey` en el portal de
   PEY con el secreto correspondiente.

## Post-despliegue

- Smoke test: login admin (`admin@puestito.mx` si se corrió seed) → crear
  mercado → puesto → vendedor → producto → abrir caja → venta → QR demo.
- Verificar que `/api/v1/webhooks/pey` responde 401 sin firma (correcto).
- Logs: Vercel → Logs / Runtime Logs; errores a Sentry si `SENTRY_DSN`.

## Rollback

Vercel → Deployments → promover un deployment anterior. Migraciones de Prisma
son hacia adelante; para revertir esquema usar `migrate deploy` del commit
anterior solo si es seguro (nunca `migrate reset` en producción).

## Bagisto backend (opcional)

Si se agrega un backend Bagisto/Laravel: desplegarlo fuera de Vercel (Railway,
Fly.io, VPS) con MySQL/MariaDB, apuntar `NEXT_PUBLIC_BAGISTO_ENDPOINT` y
`NEXT_PUBLIC_BAGISTO_STOREFRONT_KEY`. Sin él, el marketplace Puestito funciona
con Neon (`/mercados`) y el storefront Bagisto queda en modo degradado.
