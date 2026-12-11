import { NextRequest } from "next/server";
import { z } from "zod";
import { ok, fail, parseBody } from "@/lib/api";
import { handleChatRules } from "@/modules/chat/intents";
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
  message: z.string().min(1).max(500),
  context: z.enum(["storefront", "seller", "admin"]),
  marketId: z.string().max(64).optional(),
  conversationId: z.string().max(64).optional(),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(1000),
      }),
    )
    .max(10)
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
    reply:
      "Hmm, no estoy seguro de cómo ayudarte con eso. Puedo buscar productos, mostrar promociones, horarios y cómo llegar a los mercados.\n\nPrueba con: *\"¿dónde hay aguacate?\"* o *\"¿qué promociones hay?\"*",
    suggestions: ["Buscar aguacate", "¿Qué promociones hay?", "¿Qué mercados hay?", "¿A qué hora abren?"],
  },
  seller: {
    reply:
      "No entendí del todo. Puedo decirte tus ventas de hoy, inventario bajo, estado de caja, pedidos pendientes y lo que más se vende.\n\nEjemplos: *\"¿cuánto vendí hoy?\"*, *\"¿qué se me está acabando?\"*, *\"¿cómo va mi caja?\"*",
    suggestions: ["¿Cuánto vendí hoy?", "¿Qué se me está acabando?", "¿Cómo va mi caja?"],
  },
  admin: {
    reply:
      "No entendí del todo. Puedo darte el resumen general, mercados, puestos y ventas.\n\nEjemplos: *\"resumen general\"*, *\"¿qué mercados hay?\"*, *\"¿cuánto se vendió hoy?\"*",
    suggestions: ["Resumen general", "¿Qué mercados hay?", "¿Cuánto se vendió hoy?"],
  },
};

export async function POST(req: NextRequest) {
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
  });

  // Historial: el persistido tiene prioridad; el del cliente es fallback
  // para el primer mensaje de una conversación recién creada.
  const persisted = conversationId ? await loadHistory(conversationId) : [];
  const history = persisted.length ? persisted : (data.history ?? []);

  // 1) Reglas con datos reales
  const ruleReply = await handleChatRules(
    message,
    context,
    data.marketId,
    session.stallIds,
  );
  let reply: ChatReply;
  if (ruleReply) {
    reply = ruleReply;
  } else if (llmConfigured()) {
    const llmText = await askLlm(context, message, history, session.dataContext);
    reply = llmText
      ? { reply: llmText, suggestions: FALLBACKS[context].suggestions }
      : FALLBACKS[context];
  } else {
    reply = FALLBACKS[context];
  }

  // Persistir turno (usuario + asistente).
  if (conversationId) {
    await appendMessage(conversationId, "user", message);
    await appendMessage(conversationId, "assistant", reply.reply);
    void pruneConversations({
      userId: session.userId,
      guestToken: session.guestToken,
    });
  }

  return ok({ ...reply, conversationId });
}
