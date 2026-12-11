import { NextRequest } from "next/server";
import { z } from "zod";
import { ok, fail, parseBody } from "@/lib/api";
import { requireSameOrigin } from "@/lib/security";
import { groundedContext, handleChatRules, normalize } from "@/modules/chat/intents";
import { extractActionTags, navigationIntent, sanitizeReply } from "@/modules/chat/app-scope";
import { detectAction } from "@/modules/chat/actions";
import { askLlm, llmConfigured } from "@/modules/chat/llm";
import { resolveChatSession } from "@/modules/chat/context";
import {
  appendMessage,
  loadHistory,
  pruneConversations,
  resolveConversation,
} from "@/modules/chat/store";
import type { ChatContext, ChatReply } from "@/modules/chat/types";

export const dynamic = "force-dynamic";

const chatSchema = z.object({
  message: z.string().min(1).max(800),
  context: z.enum(["storefront", "seller", "admin"]),
  marketId: z.string().max(64).optional(),
  conversationId: z.string().max(64).optional(),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(2000),
      }),
    )
    .max(12)
    .optional(),
});

// Rate limit por IP (en memoria; el proxy.ts ya limita /api en general)
const chatHits = new Map<string, { count: number; reset: number }>();
const CHAT_LIMIT = 25; // mensajes por minuto
const CHAT_WINDOW = 60_000;

function chatRateLimit(ip: string): boolean {
  const now = Date.now();
  const rec = chatHits.get(ip);
  if (!rec || now > rec.reset) {
    chatHits.set(ip, { count: 1, reset: now + CHAT_WINDOW });
    return true;
  }
  if (rec.count >= CHAT_LIMIT) return false;
  rec.count++;
  return true;
}

const FALLBACKS: Record<ChatContext, ChatReply> = {
  storefront: {
    reply: "Hmm, no estoy seguro de cómo ayudarte con eso. Puedo buscar productos, mostrar promociones, horarios, darte la ruta a un mercado o llevarte a cualquier sección de Puestito.\n\nPrueba con: *\"¿dónde hay aguacate?\"*, *\"¿cómo llego?\"* o *\"llévame a registrar mi puesto\"*",
    suggestions: ["Buscar aguacate", "¿Qué promociones hay?", "¿Qué mercados hay?", "¿A qué hora abren?"],
  },
  seller: {
    reply: "No entendí del todo. Puedo decirte tus ventas de hoy, inventario bajo, estado de caja, pedidos pendientes y lo que más se vende, o llevarte a cualquier pantalla.\n\nEjemplos: *\"¿cuánto vendí hoy?\"*, *\"¿qué se me está acabando?\"*, *\"llévame a la caja\"*",
    suggestions: ["¿Cuánto vendí hoy?", "¿Qué se me está acabando?", "¿Cómo va mi caja?", "¿Tengo pedidos nuevos?"],
  },
  admin: {
    reply: "No entendí del todo. Puedo darte el resumen general, mercados, puestos y ventas, o llevarte a cualquier sección del panel.\n\nEjemplos: *\"resumen general\"*, *\"¿cuánto se vendió hoy?\"*, *\"abre los reportes\"*",
    suggestions: ["Resumen general", "¿Qué mercados hay?", "¿Cuánto se vendió hoy?"],
  },
};

export async function POST(req: NextRequest) {
  // El asistente solo se usa desde la propia app (nada de uso externo).
  const originError = requireSameOrigin(req);
  if (originError) return originError;

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  if (!chatRateLimit(ip)) {
    return fail("Demasiados mensajes. Espera un momento e intenta de nuevo.", 429);
  }

  const { data, error } = await parseBody(req, chatSchema);
  if (error) return error;

  const context: ChatContext = data.context;
  const message = data.message.trim();

  const session = await resolveChatSession(req, context);
  if (session instanceof Response) return session;

  // Persistencia: conversación por identidad + contexto.
  const conversationId = await resolveConversation({
    conversationId: data.conversationId,
    userId: session.userId,
    guestToken: session.guestToken,
    context,
    firstMessage: message,
  }).catch(() => null);

  // Historial: el persistido tiene prioridad; el del cliente es fallback
  // para el primer mensaje de una conversación recién creada.
  const persisted = conversationId ? await loadHistory(conversationId).catch(() => []) : [];
  const history = persisted.length ? persisted : (data.history ?? []);

  let reply: ChatReply;

  // 0) Navegación libre dentro de la app: "llévame a caja", "abre inventario"
  const nav = navigationIntent(normalize(message), context);
  // 0.5) Acciones confirmables: "agrega 1 kg de jitomate al carrito", "súmale 10 kg de aguacate"
  const actionReply = nav
    ? null
    : await detectAction(message, context, { marketId: data.marketId, stallIds: session.stallIds }).catch((e) => {
        console.error("[chat] detección de acción falló:", e);
        return null;
      });
  // 1) Reglas con datos reales
  const ruleReply = nav || actionReply
    ? null
    : await handleChatRules(message, context, data.marketId, session.stallIds).catch((e) => {
        console.error("[chat] reglas fallaron, se usa el LLM:", e);
        return null;
      });

  if (nav) {
    reply = nav;
  } else if (actionReply) {
    reply = actionReply;
  } else if (ruleReply) {
    reply = ruleReply;
  } else if (llmConfigured()) {
    // 2) LLM: conversación libre, acotada a Puestito
    const dataContext = await groundedContext(context, message, session.dataContext, data.marketId);
    const llmText = await askLlm(context, message, history, dataContext);
    if (llmText) {
      const { text, actions } = extractActionTags(llmText, context);
      reply = {
        reply: text,
        actions: actions.length ? actions : undefined,
        suggestions: FALLBACKS[context].suggestions,
      };
    } else {
      reply = FALLBACKS[context];
    }
  } else {
    reply = FALLBACKS[context];
  }

  // Nada de enlaces externos: solo rutas internas permitidas.
  reply = sanitizeReply(reply, context);

  // Persistir turno (usuario + asistente).
  if (conversationId) {
    try {
      await appendMessage(conversationId, "user", message);
      await appendMessage(conversationId, "assistant", reply.reply);
      void pruneConversations({
        userId: session.userId,
        guestToken: session.guestToken,
      }).catch(() => {});
    } catch (e) {
      console.error("[chat] no se pudo guardar el turno:", e);
    }
  }

  return ok({ ...reply, conversationId });
}
