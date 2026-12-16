/**
 * Segundo paso al entrar: contraseña + código por SMS para administradores y vendedores
 * (los compradores entran solo con contraseña). Lo usan el login web, el móvil y el registro.
 */
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { consumeRateLimit } from "@/lib/rate-limit";
import { checkSmsCode, maskPhone, sendSmsCode, smsMode } from "@/lib/sms";
import { normalizeMxPhone } from "@/lib/phone";

const CODE_TTL_MS = 10 * 60_000; // lo mismo que dura un código de Twilio Verify
const MAX_ATTEMPTS = 5;
const RESEND_MS = 30_000;
/** Tras confirmar el celular en el registro: tiempo para terminar el alta y entrar sin otro código. */
const VERIFIED_TTL_MS = 30 * 60_000;

export type CodeSent = { status: "sent"; challengeId: string; hint: string };
export type CodeProblem = { status: "error"; message: string; retryable?: boolean };
export type SecondFactorResult = { status: "ok" } | { status: "phone"; message?: string } | CodeSent | CodeProblem;

export const codesEnabled = () => smsMode() !== "off";

/** Manda un código a `phone`. Si acaba de salir uno para la misma persona, reutiliza ese. */
export async function requestCode(subject: string, phone: string, ip: string): Promise<CodeSent | CodeProblem> {
  const recent = await prisma.authChallenge.findFirst({
    where: { subject, phone, verifiedAt: null, consumedAt: null, attempts: { lt: MAX_ATTEMPTS }, createdAt: { gt: new Date(Date.now() - RESEND_MS) } },
    orderBy: { createdAt: "desc" },
    select: { id: true },
  });
  if (recent) return { status: "sent", challengeId: recent.id, hint: maskPhone(phone) };

  const hour = 3600_000;
  // Por IP el tope es amplio: un mercado completo puede compartir la misma red.
  for (const [key, max] of [[`sms-phone:${phone}`, 6], [`sms-subject:${subject}`, 6], [`sms-ip:${ip}`, 40]] as const) {
    const r = await consumeRateLimit(key, max, hour);
    if (!r.allowed) return { status: "error", message: `Pediste demasiados códigos. Intenta de nuevo en ${Math.ceil(r.retryAfterSec / 60)} minutos.` };
  }
  if (!(await sendSmsCode(phone))) {
    return { status: "error", message: "No pudimos enviarte el código por SMS. Revisa el número o intenta de nuevo en un momento." };
  }
  const c = await prisma.authChallenge.create({
    data: { subject, phone, expiresAt: new Date(Date.now() + CODE_TTL_MS) },
    select: { id: true },
  });
  return { status: "sent", challengeId: c.id, hint: maskPhone(phone) };
}

/** Revisa el código contra el reto de ESA persona. Devuelve el celular confirmado. */
export async function verifyCode(subject: string, challengeId: string, code: string): Promise<{ status: "ok"; phone: string } | CodeProblem> {
  const expired: CodeProblem = { status: "error", message: "Ese código ya venció. Pide uno nuevo." };
  // El intento se cuenta antes de revisar, en una sola operación: muchas peticiones a la vez no dan intentos extra.
  const took = await prisma.authChallenge.updateMany({
    where: { id: challengeId, subject, verifiedAt: null, consumedAt: null, attempts: { lt: MAX_ATTEMPTS }, expiresAt: { gt: new Date() } },
    data: { attempts: { increment: 1 } },
  });
  if (!took.count) return expired;
  const c = await prisma.authChallenge.findUniqueOrThrow({ where: { id: challengeId }, select: { phone: true, attempts: true } });
  const result = await checkSmsCode(c.phone, code.replace(/\s/g, ""));
  if (result === "expired") return expired;
  if (result === "error") return { status: "error", message: "No pudimos revisar el código. Intenta de nuevo en un momento.", retryable: true };
  if (result === "wrong") {
    const left = MAX_ATTEMPTS - c.attempts;
    return left > 0
      ? { status: "error", message: `El código no coincide. Te ${left === 1 ? "queda 1 intento" : `quedan ${left} intentos`}.`, retryable: true }
      : { status: "error", message: "Demasiados intentos. Pide un código nuevo." };
  }
  const won = await prisma.authChallenge.updateMany({ where: { id: challengeId, verifiedAt: null }, data: { verifiedAt: new Date() } });
  return won.count ? { status: "ok", phone: c.phone } : expired;
}

/** ¿Este reto del registro ya quedó confirmado para ese correo y ese celular? (reintentos del alta) */
export async function isVerified(subject: string, challengeId: string, phone: string): Promise<boolean> {
  const n = await prisma.authChallenge.count({
    where: { id: challengeId, subject, phone, consumedAt: null, verifiedAt: { gt: new Date(Date.now() - VERIFIED_TTL_MS) } },
  });
  return n > 0;
}

/** Gasta un reto ya confirmado para abrir UNA sesión; debe ser del celular de seguridad de la cuenta. */
async function consumeVerified(subject: string, challengeId: string, phone: string): Promise<boolean> {
  const r = await prisma.authChallenge.updateMany({
    where: { id: challengeId, subject, phone, consumedAt: null, verifiedAt: { gt: new Date(Date.now() - VERIFIED_TTL_MS) } },
    data: { consumedAt: new Date() },
  });
  return r.count === 1;
}

/**
 * Se llama SOLO después de validar la contraseña. Sin código, lo envía y responde "sent";
 * con el código correcto responde "ok". Quien no tiene celular registrado lo da aquí ("phone")
 * y queda guardado cuando confirma el código.
 */
export async function secondFactor(
  userId: string,
  input: { code?: string; challengeId?: string; phone?: string },
  ip: string,
): Promise<SecondFactorResult> {
  if (!codesEnabled()) return { status: "ok" };
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: {
      phone: true,
      securityPhone: true,
      _count: { select: { roles: { where: { role: { not: "CUSTOMER" } } }, memberships: true, marketMemberships: true, stallMemberships: true } },
    },
  });
  if (!Object.values(user._count).some((n) => n > 0)) return { status: "ok" }; // comprador

  if (input.challengeId && input.code) {
    const v = await verifyCode(userId, input.challengeId, input.code);
    if (v.status !== "ok") return v;
    // Un código enviado a otro número (pedido antes de confirmar el bueno) no abre la cuenta.
    if (user.securityPhone && v.phone !== user.securityPhone) return { status: "error", message: "Ese código ya no sirve. Entra de nuevo." };
    if (!user.securityPhone) {
      // Solo si sigue vacío: dos altas a la vez no se pisan el número.
      const saved = await prisma.user.updateMany({
        where: { id: userId, securityPhone: null },
        data: { securityPhone: v.phone, securityPhoneVerifiedAt: new Date(), ...(user.phone ? {} : { phone: v.phone }) },
      });
      if (!saved.count) return { status: "error", message: "Tu celular de seguridad ya estaba registrado. Entra de nuevo." };
      await audit({ actorId: userId, action: "auth.security_phone_verified", entityType: "User", entityId: userId, ipAddress: ip, metadata: { last4: v.phone.slice(-4) } });
    }
    return (await consumeVerified(userId, input.challengeId, v.phone)) ? { status: "ok" } : { status: "error", message: "Ese código ya se usó. Pide uno nuevo." };
  }
  // Recién registrado: ya confirmó su celular hace un momento, no se le pide otro código.
  if (input.challengeId && user.securityPhone && (await consumeVerified(userId, input.challengeId, user.securityPhone))) return { status: "ok" };

  // El número que ya está registrado manda; el que se escribe en el login solo cuenta si no hay ninguno.
  const registered = user.securityPhone ?? normalizeMxPhone(user.phone);
  if (registered) return requestCode(userId, registered, ip);
  if (!input.phone) return { status: "phone" };
  const typed = normalizeMxPhone(input.phone);
  if (!typed) return { status: "phone", message: "Escribe un celular de México a 10 números." };
  return requestCode(userId, typed, ip);
}

/** Borra retos viejos (lo llama el cron diario). */
export async function purgeChallenges(olderThanMs = 24 * 3600_000): Promise<number> {
  return (await prisma.authChallenge.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - olderThanMs) } } })).count;
}
