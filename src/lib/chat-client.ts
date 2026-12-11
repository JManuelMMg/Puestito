"use client";

import { apiFetch } from "@/lib/fetch";
import { getGuestToken } from "@/lib/storefront/cart-client";
import type { ChatContext, ChatReply } from "@/modules/chat/types";

/** Headers comunes: token de invitado para persistir conversaciones. */
function chatHeaders(extra?: Record<string, string>): Record<string, string> {
  return {
    "x-guest-token": getGuestToken(),
    ...extra,
  };
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  suggestions?: string[];
  actions?: { label: string; href: string }[];
}

export interface ConversationSummary {
  id: string;
  context: string;
  title: string | null;
  createdAt: string;
  updatedAt: string;
  _count: { messages: number };
}

export interface StreamHandlers {
  onMeta?: (conversationId: string) => void;
  onToken?: (text: string) => void;
  onDone?: (reply: ChatReply & { conversationId?: string }) => void;
  onError?: (message: string) => void;
}

/** Envío simple (no streaming) — usado por el modo En Vivo y Flutter. */
export async function sendChatMessage(opts: {
  message: string;
  context: ChatContext;
  marketId?: string;
  conversationId?: string | null;
  history?: { role: "user" | "assistant"; content: string }[];
}): Promise<(ChatReply & { conversationId?: string }) | null> {
  const res = await apiFetch("/api/v1/chat", {
    method: "POST",
    headers: chatHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({
      message: opts.message,
      context: opts.context,
      marketId: opts.marketId,
      conversationId: opts.conversationId ?? undefined,
      history: opts.history?.slice(-6),
    }),
  });
  const json = await res.json();
  if (!json.ok) return null;
  return json.data as ChatReply & { conversationId?: string };
}

/**
 * Envío con streaming SSE. Devuelve un AbortController para poder
 * detener la respuesta desde la UI.
 */
export function sendChatMessageStream(
  opts: {
    message: string;
    context: ChatContext;
    marketId?: string;
    conversationId?: string | null;
  },
  handlers: StreamHandlers,
): AbortController {
  const controller = new AbortController();

  void (async () => {
    try {
      const res = await apiFetch("/api/v1/chat/stream", {
        method: "POST",
        headers: chatHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          message: opts.message,
          context: opts.context,
          marketId: opts.marketId,
          conversationId: opts.conversationId ?? undefined,
        }),
        signal: controller.signal,
      });
      if (!res.ok || !res.body) {
        handlers.onError?.("No se pudo conectar con el asistente");
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let currentEvent = "";

      const handlePayload = (event: string, raw: string) => {
        try {
          const data = JSON.parse(raw);
          if (event === "meta") handlers.onMeta?.(data.conversationId);
          else if (event === "token") handlers.onToken?.(data.text ?? "");
          else if (event === "done") handlers.onDone?.(data);
          else if (event === "error") handlers.onError?.(data.message ?? "Error");
        } catch {
          // payload parcial
        }
      };

      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (line.startsWith("event:")) {
            currentEvent = line.slice(6).trim();
          } else if (line.startsWith("data:")) {
            handlePayload(currentEvent, line.slice(5).trim());
          }
        }
      }
      // flush
      if (buffer.trim().startsWith("data:")) {
        handlePayload(currentEvent, buffer.trim().slice(5).trim());
      }
    } catch (e) {
      if ((e as Error)?.name !== "AbortError") {
        handlers.onError?.("Error de conexión con el asistente");
      }
    }
  })();

  return controller;
}

export async function listConversations(
  context?: ChatContext,
): Promise<ConversationSummary[]> {
  const res = await apiFetch(
    `/api/v1/chat/conversations${context ? `?context=${context}` : ""}`,
    { headers: chatHeaders() },
  );
  const json = await res.json();
  if (!json.ok) return [];
  return json.data?.conversations ?? [];
}

export async function getConversation(id: string) {
  const res = await apiFetch(`/api/v1/chat/conversations/${id}`, {
    headers: chatHeaders(),
  });
  const json = await res.json();
  if (!json.ok) return null;
  return json.data?.conversation ?? null;
}

export async function deleteConversation(id: string): Promise<boolean> {
  const res = await apiFetch(`/api/v1/chat/conversations/${id}`, {
    method: "DELETE",
    headers: chatHeaders(),
  });
  const json = await res.json().catch(() => null);
  return Boolean(json?.ok);
}

/** Estado del modo En Vivo con OpenAI Realtime. */
export async function startLiveSession(): Promise<{
  configured: boolean;
  mode?: string;
  clientSecret?: string;
  reason?: string;
} | null> {
  const res = await apiFetch("/api/v1/chat/live", { method: "POST" });
  const json = await res.json();
  if (!json.ok) return { configured: false, reason: json.error };
  return json.data;
}
