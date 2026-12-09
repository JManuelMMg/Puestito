# Contribuir a Puestito

## Setup local

```bash
npm install
cp .env.example .env        # completar DATABASE_URL, NEXTAUTH_*, etc.
npx prisma migrate deploy
npx prisma generate
node prisma/seed.mjs        # datos demo (opcional)
npm run dev
```

Paneles: `/admin` (administración de mercados), `/puesto` (POS vendedor),
`/mercados` (marketplace), `/customer/login` (storefront Bagisto).

## Verificación antes de PR

```bash
npm run lint        # 0 errores
npm run typecheck   # tsc --noEmit
npm run build       # next build
npx vitest run      # tests unitarios
```

## Convenciones

- TypeScript strict; componentes en `src/components`, rutas API en
  `src/app/api/v1`, dominio en `src/modules/*`.
- Validación de entrada siempre con Zod; respuestas con helpers de
  `src/lib/api.ts`.
- Permisos con `src/lib/authz.ts` — nunca confiar en el cliente.
- Dinero: `Decimal`/`src/lib/money.ts`; importes nunca en `number` flotante.
- Webhooks: firma antes de procesar, idempotencia obligatoria.
- Comentarios solo cuando aporten; sin emojis en código.
- Commits: mensaje conciso enfocado en el "por qué".

## Tests

Vitest para unitarios (dinero, RBAC, idempotencia, estados de pago). Playwright
para E2E del flujo de aceptación (ver sección 29 del prompt maestro).
