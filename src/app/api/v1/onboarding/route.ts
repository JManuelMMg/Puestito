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
import { distanceMeters, MAX_STALL_DISTANCE_M, polygonCenter, type LatLngPoint } from "@/lib/geo";
import { codesEnabled, isVerified, requestCode, verifyCode } from "@/lib/second-factor";
import { normalizeMxPhone } from "@/lib/phone";
import { checkSellerSpace, SELLER_SPACE_LIMITS, spaceNumber } from "@/lib/stall-space";

export const dynamic = "force-dynamic";

const schema = z.object({
  name: z.string().trim().min(2).max(120),
  stallName: z.string().trim().min(2).max(80),
  marketId: z.string().min(1).max(40),
  stallNumber: z.string().trim().min(1).max(12).regex(/^[\p{L}\p{N} -]+$/u),
  phone: z.string().trim().regex(/^\+?[0-9 ]{10,16}$/).optional(),
  // Ubicación del puesto marcada en el registro (opcional; van juntas).
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  // Contorno del puesto trazado por el vendedor (opcional). Solo se usa si su número no está ya en el plano.
  space: z
    .array(z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }))
    .min(3)
    .max(SELLER_SPACE_LIMITS.maxVertices)
    .optional(),
  email: z.string().trim().email().max(255),
  password: z.string().min(8).max(100),
  // Confirmación del celular: la primera petición manda el SMS; la segunda trae el código.
  challengeId: z.string().max(40).optional(),
  code: z.string().max(10).optional(),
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
  const market = await prisma.market.findFirst({
    where: { id: data.marketId, status: "ACTIVE" },
    select: { id: true, organizationId: true, latitude: true, longitude: true, boundary: true },
  });
  if (!market) return fail("Ese mercado no está disponible", 404);

  // Ubicación: la que marcó el vendedor (debe quedar dentro del mercado) o, si su número
  // ya está dibujado en el plano del mercado, el centro de ese espacio.
  let pin: LatLngPoint | null = null;
  if ((data.latitude == null) !== (data.longitude == null)) return fail("La ubicación del puesto está incompleta.", 422);
  if (data.latitude != null && data.longitude != null) {
    pin = { lat: data.latitude, lng: data.longitude };
    if (market.latitude != null && market.longitude != null) {
      const d = distanceMeters({ lat: Number(market.latitude), lng: Number(market.longitude) }, pin);
      if (d > MAX_STALL_DISTANCE_M) return fail(`La ubicación que marcaste queda a ${Math.round(d)} m del mercado. Ponla dentro del mercado.`, 422);
    }
  } else {
    const space = await prisma.stallSpace.findUnique({
      where: { marketId_number: { marketId: market.id, number: data.stallNumber.toUpperCase() } },
      select: { polygon: true },
    });
    const poly = Array.isArray(space?.polygon) ? (space.polygon as LatLngPoint[]) : null;
    if (poly && poly.length >= 3) pin = polygonCenter(poly);
  }

  // Trazo del puesto: se guarda solo si su número aún no está en el plano del mercado.
  let newSpace: { polygon: LatLngPoint[]; areaM2: number } | null = null;
  if (data.space) {
    const number = spaceNumber(data.stallNumber);
    const spaces = await prisma.stallSpace.findMany({ where: { marketId: market.id }, select: { number: true, polygon: true } });
    if (!spaces.some((sp) => sp.number === number)) {
      const boundary = Array.isArray(market.boundary) ? (market.boundary as LatLngPoint[]) : [];
      const check = checkSellerSpace({
        polygon: data.space,
        market: {
          center: market.latitude != null && market.longitude != null ? { lat: Number(market.latitude), lng: Number(market.longitude) } : null,
          boundary: boundary.length >= 3 ? boundary : null,
        },
        others: spaces.map((sp) => ({ number: sp.number, polygon: Array.isArray(sp.polygon) ? (sp.polygon as LatLngPoint[]) : [] })),
      });
      if (!check.ok) return fail(check.error, 422);
      newSpace = { polygon: data.space, areaM2: check.areaM2 };
      pin = check.center;
    }
  }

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

  // Celular confirmado por SMS antes de crear nada. El número de puesto se revisa primero
  // para no gastar un SMS en un registro que no va a pasar.
  const subject = `signup:${email}`;
  let securityPhone: string | null = null;
  if (codesEnabled()) {
    const phone = normalizeMxPhone(data.phone);
    if (!phone) return fail("Escribe tu celular a 10 números para mandarte el código.", 422, { phoneInvalid: true });
    const taken = await prisma.stall.count({ where: { marketId: market.id, number: data.stallNumber.toUpperCase() } });
    if (taken) return fail("Ya hay un puesto con ese número en este mercado. Revisa el número.", 409);

    if (!(data.challengeId && (await isVerified(subject, data.challengeId, phone)))) {
      if (data.challengeId && data.code) {
        const v = await verifyCode(subject, data.challengeId, data.code);
        if (v.status !== "ok") return fail(v.message, 401, { codeRequired: true });
        if (v.phone !== phone) return fail("Cambiaste tu celular. Pide un código nuevo.", 401, { codeRequired: true });
      } else {
        const sent = await requestCode(subject, phone, ip);
        if (sent.status !== "sent") return fail(sent.message, 429, { codeRequired: true });
        return fail("Te mandamos un código por SMS", 401, { codeRequired: true, challengeId: sent.challengeId, hint: sent.hint });
      }
    }
    securityPhone = phone;
  }

  const passwordHash = await bcrypt.hash(data.password, PASSWORD_HASH_COST);
  try {
    const created = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { name: data.name, email, passwordHash, phone: data.phone?.replace(/\s/g, ""), ...(securityPhone ? { securityPhone, securityPhoneVerifiedAt: new Date() } : {}) },
        select: { id: true },
      });
      const stall = await tx.stall.create({
        data: {
          marketId: market.id,
          number: data.stallNumber.toUpperCase(),
          name: data.stallName,
          status: "PENDING",
          ...(pin ? { latitude: pin.lat, longitude: pin.lng } : {}),
        },
        select: { id: true },
      });
      await tx.userRole.create({ data: { userId: user.id, role: "MERCHANT" } });
      await tx.stallMember.create({ data: { stallId: stall.id, userId: user.id, role: "MERCHANT" } });
      await tx.merchant.create({ data: { stallId: stall.id, userId: user.id, phone: data.phone?.replace(/\s/g, "") } });
      if (newSpace) {
        await tx.stallSpace.create({
          data: { marketId: market.id, number: spaceNumber(data.stallNumber), polygon: newSpace.polygon, areaM2: newSpace.areaM2, drawnBy: "SELLER" },
        });
      }
      // El reto confirmado pasa a la cuenta nueva: con él entra ahora mismo, sin un segundo SMS.
      if (securityPhone && data.challengeId) await tx.authChallenge.updateMany({ where: { id: data.challengeId, subject }, data: { subject: user.id } });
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
