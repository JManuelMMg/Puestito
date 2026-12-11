# Puestito

**El poder de tu negocio, en la palma de tu mano.**

Plataforma fintech y de comercio para mercados populares de México (tianguis,
puestos semifijos, vendedores ambulantes). POS móvil con cobros CoDi vía PEY,
caja, inventario, analítica, marketplace y storefront de compra — Next.js 16 +
TypeScript + PostgreSQL (Neon) + Prisma, desplegada en Vercel. App móvil en
Flutter.

## Módulos

- **`/puesto`** — Panel del vendedor: dashboard, cobrar, QR CoDi, ventas,
  productos, inventario, caja, ajustes (mobile-first, PWA).
- **`/admin`** — Administración: organizaciones, mercados, puestos, analítica
  y reportes.
- **`/mercados`** — Marketplace de mercados y puestos.
- **Storefront** — Compra en web (`/`, `/productos`, `/cart`, `/checkout`,
  `/cuenta`) y en la app Flutter, ambos sobre la API REST propia `/api/v1/store`.
- **`/api/v1/*`** — API de negocio (ventas, CoDi, caja, inventario, bancos).
- **`/api/v1/webhooks/pey`** — Webhooks PEY firmados (Standard Webhooks).

## Stack

Next.js 16 (App Router, Turbopack) · React 19 · TypeScript strict · Tailwind
v4 / HeroUI · NextAuth v4 · Prisma 6 + Neon PostgreSQL · PEY CoDi API ·
Recharts · Vitest · PWA (manifest + service worker).

## Quick start

```bash
npm install
cp .env.example .env     # completar variables (ver ENVIRONMENT.md)
npx prisma migrate deploy
npx prisma generate
node prisma/seed.mjs     # Mercado Puestito Central (demo)
npm run dev
```

## Documentación

| Doc | Contenido |
|---|---|
| [ARCHITECTURE.md](ARCHITECTURE.md) | Arquitectura y decisiones de la plataforma |
| [ENVIRONMENT.md](ENVIRONMENT.md) | Variables de entorno y secretos |
| [DATABASE.md](DATABASE.md) | Esquema Prisma, multi-tenant, reglas financieras |
| [API.md](API.md) | Endpoints `/api/v1` y webhook PEY |
| [PAYMENTS.md](PAYMENTS.md) | Integración PEY/CoDi, QR, webhooks, modo demo |
| [SECURITY.md](SECURITY.md) | Auth, RBAC, cifrado, auditoría, cumplimiento |
| [DEPLOYMENT.md](DEPLOYMENT.md) | Despliegue Vercel + Neon reproducible |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Setup, convenciones y verificación |
