import { NextRequest } from "next/server";
import { ok, fail } from "@/lib/api";
import { getPrincipalFromRequest } from "@/lib/api";
import { guestTokenFrom } from "@/lib/store/shared";
import { prisma } from "@/lib/prisma";
import { verifyCsrf } from "@/lib/security";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

async function ownedConversation(req: NextRequest, id: string) {
  const principal = await getPrincipalFromRequest(req);
  const guestToken = guestTokenFrom(req);
  if (!principal && !guestToken) return null;
  return prisma.chatConversation.findFirst({
    where: {
      id,
      ...(principal
        ? { userId: principal.userId }
        : { guestToken: guestToken ?? "__none__" }),
    },
    include: {
      messages: { orderBy: { createdAt: "asc" }, take: 200 },
    },
  });
}

/** GET /api/v1/chat/conversations/:id — detalle con mensajes. */
export async function GET(req: NextRequest, { params }: Params) {
  const { id } = await params;
  const conv = await ownedConversation(req, id);
  if (!conv) return fail("Conversación no encontrada", 404);
  return ok({ conversation: conv });
}

/** DELETE /api/v1/chat/conversations/:id — el usuario borra su historial. */
export async function DELETE(req: NextRequest, { params }: Params) {
  const { id } = await params;
  const principal = await getPrincipalFromRequest(req);
  if (principal) {
    const csrfError = verifyCsrf(req, principal.userId);
    if (csrfError) return csrfError;
  }
  const conv = await ownedConversation(req, id);
  if (!conv) return fail("Conversación no encontrada", 404);
  await prisma.chatConversation.delete({ where: { id: conv.id } });
  return ok({ deleted: true });
}
