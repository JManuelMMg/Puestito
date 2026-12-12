import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, fail } from "@/lib/api";
import { clientIp, consumeRateLimit, tooManyRequests } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** POST /api/v1/store/newsletter — suscribe un email al boletín. */
export async function POST(req: NextRequest) {
  const rl = await consumeRateLimit(`newsletter:${clientIp(req)}`, 5, 3600000);
  if (!rl.allowed) return tooManyRequests(rl.retryAfterSec);
  const body = await req.json().catch(() => null);
  const email = body?.email?.toString().trim().toLowerCase();
  if (!email || !EMAIL_RE.test(email)) {
    return fail("Email inválido", 400);
  }

  try {
    await prisma.storeSubscriber.upsert({
      where: { email },
      update: {},
      create: { email },
    });
    return ok({ subscribed: true });
  } catch {
    return fail("No se pudo completar la suscripción", 500);
  }
}
