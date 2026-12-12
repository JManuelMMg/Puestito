import { NextRequest } from "next/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ok, fail, parseBody } from "@/lib/api";
import { checkLoginAttempts, recordFailedAttempt } from "@/lib/rate-limit";
import { PASSWORD_HASH_COST, weakPasswordReason } from "@/lib/login-guard";
import { requireSameOrigin } from "@/lib/security";
import { audit } from "@/lib/audit";

export const dynamic = "force-dynamic";

const schema = z.object({
  name: z.string().trim().min(2).max(120),
  stallName: z.string().trim().min(2).max(80),
  marketId: z.string().min(1).max(40),
  stallNumber: z.string().trim().min(1).max(12).regex(/^[\p{L}\p{N} -]+$/u),
  phone: z.string().trim().regex(/^\+?[0-9 ]{10,16}$/).optional(),
  email: z.string().trim().email().max(255),
  password: z.string().min(8).max(100),
});

/**
 * POST /api/v1/onboarding — alta de vendedor con su puesto en un solo paso.
 * El puesto nace PENDING: no aparece al público y no cobra dinero real hasta que el
 * administrador del mercado lo aprueba y PEY valida la CLABE. Sí permite el cobro de práctica.
 */
export async function POST(req: NextRequest) {
  const originError = requireSameOrigin(req);
  if (originError) return originError;

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown";
  if (!(await checkLoginAttempts(`register:${ip}`)).allowed) {
    return fail("Demasiados intentos de registro. Intenta más tarde.", 429);
  }

  const { data, error } = await parseBody(req, schema);
  if (error) return error;
  const weak = weakPasswordReason(data.password, data.email);
  if (weak) return fail(weak, 422);

  try {
    return await register(data, ip);
  } catch (e) {
    // Cualquier falla inesperada (base de datos dormida, red interna) responde JSON claro:
    // la transacción ya se revirtió, así que no quedó nada a medias y se puede reintentar.
    console.error("[onboarding] error inesperado", e instanceof Error ? e.message : e);
    return fail("No pudimos crear tu cuenta por un problema de nuestro lado. No se guardó nada; intenta de nuevo en un momento.", 503);
  }
}

async function register(data: z.infer<typeof schema>, ip: string) {
  const market = await prisma.market.findFirst({ where: { id: data.marketId, status: "ACTIVE" }, select: { id: true, organizationId: true } });
  if (!market) return fail("Ese mercado no está disponible", 404);

  const email = data.email.toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true, passwordHash: true, createdAt: true } });
  if (existing) {
    // Reintento del mismo registro (la respuesta se perdió por la red pero la cuenta sí se creó):
    // misma contraseña, cuenta recién hecha y su puesto en este mercado → se toma como éxito.
    const recent = Date.now() - existing.createdAt.getTime() < 30 * 60 * 1000;
    if (recent && existing.passwordHash && (await bcrypt.compare(data.password, existing.passwordHash))) {
      const own = await prisma.stallMember.findFirst({
        where: { userId: existing.id, role: "MERCHANT", stall: { marketId: market.id, number: data.stallNumber.toUpperCase() } },
        select: { stallId: true },
      });
      if (own) return ok({ stallId: own.stallId, resumed: true });
    }
    await recordFailedAttempt(`register:${ip}`);
    return fail("Ya existe una cuenta con ese correo. Inicia sesión.", 409);
  }

  const passwordHash = await bcrypt.hash(data.password, PASSWORD_HASH_COST);
  try {
    const created = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { name: data.name, email, passwordHash, phone: data.phone?.replace(/\s/g, "") },
        select: { id: true },
      });
      const stall = await tx.stall.create({
        data: { marketId: market.id, number: data.stallNumber.toUpperCase(), name: data.stallName, status: "PENDING" },
        select: { id: true },
      });
      await tx.userRole.create({ data: { userId: user.id, role: "MERCHANT" } });
      await tx.stallMember.create({ data: { stallId: stall.id, userId: user.id, role: "MERCHANT" } });
      await tx.merchant.create({ data: { stallId: stall.id, userId: user.id, phone: data.phone?.replace(/\s/g, "") } });
      return { userId: user.id, stallId: stall.id };
    }, { maxWait: 10_000, timeout: 20_000 }); // Neon puede tardar en despertar: sin esto la transacción vence a los 5 s.
    await audit({ actorId: created.userId, marketId: market.id, organizationId: market.organizationId, action: "onboarding.stall_created", entityType: "Stall", entityId: created.stallId });
    return ok({ stallId: created.stallId }, { status: 201 });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return fail("Ya hay un puesto con ese número en este mercado. Revisa el número.", 409);
    }
    throw e;
  }
}
