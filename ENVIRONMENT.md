# Puestito — Variables de entorno

## Públicas (`NEXT_PUBLIC_*`, visibles en el navegador)

| Variable | Descripción | Ejemplo |
|---|---|---|
| `NEXT_PUBLIC_APP_URL` | URL pública de la app | `https://puestito.vercel.app` |
| `NEXT_PUBLIC_BAGISTO_ENDPOINT` | URL del backend Bagisto (GraphQL). Opcional: sin él el marketplace usa Neon | `https://bagisto.tudominio.com` |
| `NEXT_PUBLIC_BAGISTO_STOREFRONT_KEY` | Storefront API key de Bagisto | — |
| `NEXT_PUBLIC_CARTO_API_KEY` | Key pública de CARTO Basemaps para los tiles del mapa (gratis en carto.com/basemaps/apikey). Sin ella los tiles muestran la marca "API key required" | `cb1_...` |
| `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` | Clave pública restringida para Google Maps JavaScript API. Si se configura, Google Maps reemplaza CARTO/Leaflet en los mapas de mercado y puestos. | — |

Restringe esta clave en Google Cloud por HTTP referrer (dominios de producción
y desarrollo) y limita las APIs permitidas a Maps JavaScript API. La clave es
visible para los navegadores; nunca la uses sin restricciones de dominio/cuota.

## Solo servidor (NUNCA exponer al navegador)

| Variable | Descripción |
|---|---|
| `DATABASE_URL` | Cadena pooled de Neon (`-pooler` en el host) para la app |
| `DIRECT_URL` | Conexión directa de Neon para `prisma migrate` |
| `NEXTAUTH_URL` | URL base de la app (debe coincidir con el dominio de Vercel) |
| `NEXTAUTH_SECRET` | Secreto para firmar JWT de NextAuth (`openssl rand -base64 32`) |
| `MARKET_TIMEZONE` | Zona horaria por defecto de mercados | `America/Mexico_City` |

## PEY CoDi (solo servidor)

| Variable | Descripción |
|---|---|
| `PEY_API_BASE_URL` | `https://api.pey.mx` |
| `PEY_API_KEY` | API key de PEY (portal.pey.mx). Vacío = modo demo |
| `PEY_WEBHOOK_SECRET` | Secreto `whsec_...` para validar webhooks (Standard Webhooks) |

Sin `PEY_API_KEY` el sistema opera en **modo demo**: los QR se generan localmente
con `qrString` de prueba y el estado `DEMO` queda marcado en Payment. Nunca
simula una confirmación bancaria real.

## Stripe Checkout (solo servidor)

| Variable | Descripción |
|---|---|
| `STRIPE_SECRET_KEY` | Clave secreta de Stripe para crear sesiones de Checkout. Nunca usar el prefijo `NEXT_PUBLIC_`. |
| `STRIPE_WEBHOOK_SECRET` | Secreto de firma del endpoint `/api/v1/webhooks/stripe` (`whsec_...`). |

El POS usa Stripe Checkout alojado para pagos con tarjeta. La venta permanece
pendiente hasta que el webhook firmado confirma el pago. Configura ambos valores
en el entorno local ignorado por Git y en las variables secretas del despliegue.
Para producción, registra `https://<dominio>/api/v1/webhooks/stripe` en Stripe
y habilita `checkout.session.completed`, `checkout.session.expired`,
`checkout.session.async_payment_failed` y
`checkout.session.async_payment_succeeded`.

## Opcionales

| Variable | Descripción |
|---|---|
| `SENTRY_DSN` | DSN de Sentry para monitoreo de errores |
| `WHATSAPP_ACCESS_TOKEN` | Token de WhatsApp Business Cloud API |
| `WHATSAPP_PHONE_NUMBER_ID` | ID del número emisor |
| `WHATSAPP_BUSINESS_ACCOUNT_ID` | ID de la cuenta de negocio |
| `TELEGRAM_BOT_TOKEN` | Token del bot de Telegram (de @BotFather). Habilita notificaciones de pago y los comandos `/ventas`, `/caja`, `/inventario`, `/productos`, `/ganancias`, `/reporte`, `/pagos`, `/ayuda` |
| `TELEGRAM_WEBHOOK_SECRET` | Secreto que Telegram envía en `x-telegram-bot-api-secret-token` para validar el webhook `/api/webhooks/telegram` |
| `TELEGRAM_BOT_USERNAME` | Username del bot (sin @), usado para generar el deep link de vinculación |
| `NVIDIA_API_KEY` | Key de NVIDIA NIM (build.nvidia.com) para el chatbot IA. Sin ella el chatbot responde solo con reglas. |
| `AI_BASE_URL` | Opcional. Default `https://integrate.api.nvidia.com/v1` (API compatible con OpenAI) |
| `AI_MODEL` | Opcional. Default `nvidia/nemotron-3.5-lightning-30b-a3b` |
| `AI_API_KEY` | Alternativa genérica a `NVIDIA_API_KEY` si se cambia de proveedor |
| `NVIDIA_TTS_API_KEY` | Key de NVIDIA Magpie TTS (build.nvidia.com/nvidia/magpie-tts-multilingual) para las respuestas de voz del chatbot. Sin ella el widget cae al TTS del navegador. |
| `NVIDIA_TTS_VOICE` | Opcional. Default `Magpie-Multilingual.ES-US.Ray` (lista completa en `GET /v1/audio/list_voices` del endpoint Magpie) |
| `NVIDIA_TTS_LANGUAGE` | Opcional. Default `es-US` |

## Notas

- `.env` está en `.gitignore`. Nunca subir credenciales al repo.
- En Vercel configurar las variables por ambiente (Production/Preview) en
  Project → Settings → Environment Variables.
- `DATABASE_URL` debe usar el endpoint **pooled** de Neon; `DIRECT_URL` el
  endpoint directo para migraciones.
