import { prisma } from "@/lib/prisma";
import type { ChatContext } from "@/modules/chat/types";

/**
 * Persistencia de conversaciones de Canelito.
 * - Usuarios autenticados: userId (seller/admin siempre; storefront si hay sesión).
 * - Visitantes: guestToken del header x-guest-token (misma sesión del carrito).
 * Nunca se mezclan historiales entre identidades distintas.
 */

const MAX_MESSAGES = 200; // retención por conversación
const MAX_CONVERSATIONS = 50; // retención por identidad

export async function resolveConversation(opts: {
  conversationId?: string | null;
  userId?: string | null;
  guestToken?: string | null;
  context: ChatContext;
  firstMessage?: string;
}): Promise<string | null> {
  const { conversationId, userId, guestToken, context, firstMessage } = opts;

  // Sin identidad no hay dónde persistir: el turno se responde pero no
  // se guarda (evita conversaciones huérfanas inaccesibles).
  if (!userId && !guestToken) return null;

  // Conversación existente: verificar que pertenece a esta identidad.
  if (conversationId) {
    const owned = await prisma.chatConversation.findFirst({
      where: {
        id: conversationId,
        context,
        ...(userId ? { userId } : { guestToken: guestToken ?? "__none__" }),
      },
      select: { id: true },
    });
    if (owned) {
      await prisma.chatConversation.update({
        where: { id: owned.id },
        data: { updatedAt: new Date() },
      });
      return owned.id;
    }
    // Id ajeno o inválido → se ignora y se crea una nueva (sin filtrar datos).
  }

  const title = firstMessage ? firstMessage.slice(0, 60) : null;
  const conv = await prisma.chatConversation.create({
    data: {
      userId: userId ?? null,
      guestToken: userId ? null : (guestToken ?? null),
      context,
      title,
    },
    select: { id: true },
  });
  return conv.id;
}

export async function appendMessage(
  conversationId: string,
  role: "user" | "assistant",
  content: string,
): Promise<void> {
  await prisma.chatMessage.create({
    data: { conversationId, role, content: content.slice(0, 4000) },
  });
  // Recorte de retención: conservar los últimos MAX_MESSAGES.
  const count = await prisma.chatMessage.count({ where: { conversationId } });
  if (count > MAX_MESSAGES) {
    const oldest = await prisma.chatMessage.findMany({
      where: { conversationId },
      orderBy: { createdAt: "asc" },
      select: { id: true },
      take: count - MAX_MESSAGES,
    });
    if (oldest.length) {
      await prisma.chatMessage.deleteMany({
        where: { id: { in: oldest.map((m) => m.id) } },
      });
    }
  }
}

/** Historial persistido para el system prompt (máx. últimos N mensajes). */
export async function loadHistory(
  conversationId: string,
  take = 10,
): Promise<{ role: "user" | "assistant"; content: string }[]> {
  const msgs = await prisma.chatMessage.findMany({
    where: { conversationId },
    orderBy: { createdAt: "desc" },
    take,
    select: { role: true, content: true },
  });
  return msgs
    .reverse()
    .filter((m) => m.role === "user" || m.role === "assistant")
    .map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));
}

/** Limpieza de retención: borra conversaciones viejas por identidad. */
export async function pruneConversations(identity: {
  userId?: string | null;
  guestToken?: string | null;
}): Promise<void> {
  const where = identity.userId
    ? { userId: identity.userId }
    : { guestToken: identity.guestToken ?? "__none__" };
  const old = await prisma.chatConversation.findMany({
    where,
    orderBy: { updatedAt: "desc" },
    select: { id: true },
    skip: MAX_CONVERSATIONS,
  });
  if (old.length) {
    await prisma.chatConversation.deleteMany({
      where: { id: { in: old.map((c) => c.id) } },
    });
  }
}
