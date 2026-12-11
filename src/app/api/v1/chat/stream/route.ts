import { NextRequest } from "next/server";
import { z } from "zod";
import { fail, parseBody } from "@/lib/api";
import { handleChatRules } from "@/modules/chat/intents";
import { askLlmStream, llmConfigured } from "@/modules/chat/llm";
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
});

const chatHits = new Map<string, { count: number; reset: number }>();
const CHAT_LIMIT = 25;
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
    suggestions: ["Buscar aguacate", "¿Qué promociones hay?", "¿Qué mercados hay?"],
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

function sseEncode(event: string, data: unknown): Uint8Array {
  return new TextEncoder().encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

/**
 * POST /api/v1/chat/stream — SSE con respuesta en streaming.
 * Eventos: meta {conversationId} → token {text}… → done {reply,suggestions,actions}
 *            → error {message}
 */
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

  const conversationId = await resolveConversation({
    conversationId: data.conversationId,
    userId: session.userId,
    guestToken: session.guestToken,
    context,
    firstMessage: message,
  });

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: string, payload: unknown) =>
        controller.enqueue(sseEncode(event, payload));

      try {
        send("meta", { conversationId });

        const persisted = conversationId
          ? await loadHistory(conversationId)
          : [];

        let reply: ChatReply;
        let streamed = "";

        // 1) Reglas con datos reales → respuesta completa en un solo token
        const ruleReply = await handleChatRules(
          message,
          context,
          data.marketId,
          session.stallIds,
        );

        if (ruleReply) {
          reply = ruleReply;
          send("token", { text: ruleReply.reply });
          streamed = ruleReply.reply;
        } else if (llmConfigured()) {
          // 2) LLM en streaming
          const gen = await askLlmStream(
            context,
            message,
            persisted,
            session.dataContext,
          );
          if (gen) {
            for await (const delta of gen) {
              streamed += delta;
              send("token", { text: delta });
            }
            reply = {
              reply: streamed.trim() || FALLBACKS[context].reply,
              suggestions: FALLBACKS[context].suggestions,
            };
          } else {
            reply = FALLBACKS[context];
            send("token", { text: reply.reply });
            streamed = reply.reply;
          }
        } else {
          reply = FALLBACKS[context];
          send("token", { text: reply.reply });
          streamed = reply.reply;
        }

        // Persistir turno.
        if (conversationId) {
          await appendMessage(conversationId, "user", message);
          await appendMessage(conversationId, "assistant", reply.reply);
          void pruneConversations({
            userId: session.userId,
            guestToken: session.guestToken,
          });
        }

        send("done", {
          reply: reply.reply,
          suggestions: reply.suggestions,
          actions: reply.actions,
          conversationId,
        });
      } catch (e) {
        send("error", {
          message: e instanceof Error ? e.message : "Error del asistente",
        });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
