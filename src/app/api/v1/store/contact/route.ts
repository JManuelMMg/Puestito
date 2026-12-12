import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, fail } from "@/lib/api";
import { getPrincipalFromRequest } from "@/lib/api";
import { clientIp, consumeRateLimit, tooManyRequests } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** POST /api/v1/store/contact — formulario de contacto del comprador. */
export async function POST(req: NextRequest) {
  const rl = await consumeRateLimit(`contact:${clientIp(req)}`, 5, 3600000);
  if (!rl.allowed) return tooManyRequests(rl.retryAfterSec, "Ya recibimos varios mensajes tuyos. Intenta más tarde.");
  const body = await req.json().catch(() => null);
  const name = body?.name?.toString().trim();
  const email = body?.email?.toString().trim().toLowerCase();
  const contact = body?.contact?.toString().trim();
  const message = body?.message?.toString().trim();

  if (!name || name.length > 120) return fail("Nombre inválido", 400);
  if (!email || !EMAIL_RE.test(email)) return fail("Email inválido", 400);
  if (!message || message.length > 4000) return fail("Mensaje inválido", 400);

  const principal = await getPrincipalFromRequest(req);

  const created = await prisma.contactMessage.create({
    data: {
      name,
      email,
      contact: contact || null,
      message,
      userId: principal?.userId ?? null,
    },
  });

  return ok({ success: true, id: created.id, message: "Mensaje enviado" });
}
