import { NextRequest } from "next/server";
import { ok, fail } from "@/lib/api";
import { getPrincipalFromRequest } from "@/lib/api";
import { guestTokenFrom } from "@/lib/store/shared";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

export const dynamic = "force-dynamic";

const listSchema = z.object({
  context: z.enum(["storefront", "seller", "admin"]).optional(),
});

/**
 * GET /api/v1/chat/conversations?context=storefront
 * Lista las conversaciones del usuario autenticado o del invitado
 * (x-guest-token). Privacidad: solo devuelve las de la identidad actual.
 */
export async function GET(req: NextRequest) {
  const principal = await getPrincipalFromRequest(req);
  const guestToken = guestTokenFrom(req);
  if (!principal && !guestToken) return fail("No autenticado", 401);

  const url = new URL(req.url);
  const parsed = listSchema.safeParse({
    context: url.searchParams.get("context") ?? undefined,
  });
  if (!parsed.success) return fail("Parámetros inválidos", 422);

  const conversations = await prisma.chatConversation.findMany({
    where: {
      ...(parsed.data.context ? { context: parsed.data.context } : {}),
      ...(principal
        ? { userId: principal.userId }
        : { guestToken: guestToken ?? "__none__" }),
    },
    orderBy: { updatedAt: "desc" },
    take: 30,
    select: {
      id: true,
      context: true,
      title: true,
      createdAt: true,
      updatedAt: true,
      _count: { select: { messages: true } },
    },
  });

  return ok({ conversations });
}
