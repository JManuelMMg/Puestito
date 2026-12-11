# Canelito — Asistente IA de Puestito

Canelito es el asistente conversacional de Puestito. Conoce el catálogo,
mercados, puestos, pedidos y operación del negocio; funciona para
compradores, vendedores y administradores.

## Arquitectura

```
Cliente (web ChatWidget / LivePanel · Flutter CanelitoChatScreen)
        │
        ├─ POST /api/v1/chat            → respuesta completa (reglas → LLM)
        ├─ POST /api/v1/chat/stream     → SSE: meta → token* → done
        ├─ GET/POST /api/v1/chat/conversations[/:id] → historial persistente
        └─ POST /api/v1/chat/live       → credencial efímera OpenAI Realtime (opcional)
        │
Backend (Next.js Route Handlers)
        ├─ modules/chat/context.ts      → sesión: userId/guestToken + dataContext por rol
        ├─ modules/chat/store.ts        → Prisma: ChatConversation + ChatMessage
        ├─ modules/chat/intents.ts      → reglas con datos reales (Prisma)
        ├─ modules/chat/llm.ts          → NVIDIA NIM (OpenAI-compatible) + askLlmStream
        └─ modules/voice/conversation.ts→ STT Web Speech + TTS (/api/v1/tts)
```

## Capacidades

- **Chat conversacional**: reglas deterministas primero (datos reales),
  LLM como fallback con system prompt por contexto.
- **Streaming SSE**: `/api/v1/chat/stream` emite tokens conforme el LLM
  responde; la UI muestra "pensando", permite detener y reintentar.
- **Persistencia**: cada turno se guarda en `ChatMessage`; la conversación
  se liga a `userId` (logueado) o `guestToken` (visitante) + contexto.
  Retención: `pruneConversations` poda conversaciones viejas.
- **Modo En Vivo (web)**: `LivePanel` — STT continuo es-MX (Web Speech
  API) → `/api/v1/chat` → TTS (Magpie WAV o voz del navegador), con
  barge-in (interrumpir a Canelito), subtítulos y animación reactiva.
- **Modo voz (Flutter)**: dictado continuo con `speech_to_text` +
  respuestas habladas reproduciendo el WAV de `POST /api/v1/tts`
  (NVIDIA Magpie) con `audioplayers`. `flutter_tts` se descartó por
  incompatibilidad con AGP 9.
- **OpenAI Realtime (opcional)**: si `OPENAI_API_KEY` existe,
  `/api/v1/chat/live` emite un *client secret* efímero (10 min) para
  WebRTC voz-a-voz. La clave maestra nunca sale del servidor. Rate
  limit: 6 sesiones/min por IP. Sin key → `configured:false` y el
  cliente usa el modo voz del navegador.

## Contextos y permisos

| Contexto   | Quién             | Datos que puede ver                          |
|------------|-------------------|----------------------------------------------|
| storefront | cualquier visitante| catálogo público, mercados, pedidos propios  |
| seller     | staff del puesto  | ventas, inventario, caja **solo de sus stalls** |
| admin      | admin             | métricas, mercados, puestos, ventas globales |

Las identidades (userId, stallIds, orgId) **nunca** vienen del mensaje
del modelo: `resolveChatSession` las obtiene de la sesión autenticada.

## Privacidad

- Visitantes: `guestToken` en cookie; conversaciones ligadas a ese token.
- Usuarios: conversaciones ligadas a `user.id`; `GET/DELETE
  /api/v1/chat/conversations` permite consultar y borrar historial.
- Rate limit: 25 msg/min por IP en `/api/v1/chat`.
- CSRF verificado para contextos seller/admin.

## Variables de entorno

Ver `.env.example`. Resumen:

- `NVIDIA_API_KEY` / `AI_BASE_URL` / `AI_MODEL` — LLM (server-only).
- `NVIDIA_TTS_API_KEY` / `NVIDIA_TTS_VOICE` — TTS (server-only).
- `OPENAI_API_KEY` / `OPENAI_REALTIME_MODEL` — opcional, voz-a-voz.

## Endpoints

| Método | Ruta                              | Descripción                        |
|--------|-----------------------------------|------------------------------------|
| POST   | `/api/v1/chat`                    | Mensaje → `{reply, suggestions, actions, conversationId}` |
| POST   | `/api/v1/chat/stream`             | Igual pero SSE con tokens          |
| GET    | `/api/v1/chat/conversations`      | Lista del usuario actual           |
| POST   | `/api/v1/chat/conversations`      | Nueva conversación                 |
| GET    | `/api/v1/chat/conversations/:id`  | Detalle + mensajes                 |
| DELETE | `/api/v1/chat/conversations/:id`  | Eliminar                           |
| POST   | `/api/v1/chat/live`               | Sesión En Vivo (Realtime o browser)|

## Estado / pendientes

Implementado: persistencia, streaming, historial, modo voz web,
modo voz Flutter, fallback Realtime.

Pendiente: conexión WebRTC real al SDK de OpenAI Realtime cuando se
configure `OPENAI_API_KEY` (el endpoint ya emite la credencial);
adjuntar imágenes en mensajes; tools/function-calling del LLM hacia
las reglas de negocio (hoy las "herramientas" son intents
 deterministas); memoria persistente con consentimiento explícito.
