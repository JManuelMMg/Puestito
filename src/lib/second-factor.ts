/**
 * Segundo paso al entrar: contraseña + código de una app autenticadora para administradores y
 * vendedores (los compradores entran solo con contraseña). Lo usan el login web y el móvil.
 */
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { decrypt, encrypt, sha256 } from "@/lib/crypto";
import { table } from "@/lib/db-table";
import { consumeRateLimit } from "@/lib/rate-limit";
import { matchTotp, newBackupCodes, newSecret, normalizeBackupCode, otpauthUri } from "@/lib/totp";
import type { FactorMessage } from "@/lib/factor-message";

const MAX_ATTEMPTS = 5;
const ATTEMPT_WINDOW_MS = 10 * 60_000;
const SETUP_TTL_MS = 30 * 60_000;

type Setup = { t: "2fa-setup"; userId: string; secret: string; backupCodes: string[]; expires: number };

/**
 * La clave nueva viaja cifrada en `setupToken` y solo se guarda cuando la persona escribe un código
 * correcto: un alta a medias no deja nada en la cuenta, y cada intento usa su propia clave.
 */
function startSetup(userId: string, email: string, message?: string): FactorMessage {
  const secret = newSecret();
  const backupCodes = newBackupCodes();
  const setup: Setup = { t: "2fa-setup", userId, secret, backupCodes, expires: Date.now() + SETUP_TTL_MS };
  return { status: "setup", secret, uri: otpauthUri(secret, email), backupCodes, setupToken: encrypt(JSON.stringify(setup)), ...(message ? { message } : {}) };
}

function readSetup(token: string, userId: string): Setup | null {
  try {
    const s = JSON.parse(decrypt(token)) as Setup;
    return s.t === "2fa-setup" && s.userId === userId && s.expires > Date.now() ? s : null;
  } catch {
    return null;
  }
}

/** Se llama SOLO después de validar la contraseña. Únicamente "ok" deja entrar. */
export async function secondFactor(
  userId: string,
  input: { code?: string; setupToken?: string },
  ip: string,
): Promise<{ status: "ok" } | FactorMessage> {
  if (process.env.TWO_FACTOR === "off") return { status: "ok" };
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: {
      email: true,
      totpSecret: true,
      _count: { select: { roles: { where: { role: { not: "CUSTOMER" } } }, memberships: true, marketMemberships: true, stallMemberships: true } },
    },
  });
  if (!Object.values(user._count).some((n) => n > 0)) return { status: "ok" }; // comprador

  const code = input.code?.replace(/\s/g, "");
  const enrolled = user.totpSecret;
  if (!code) return enrolled ? { status: "code" } : startSetup(userId, user.email);

  // El intento se cuenta antes de revisar: muchas peticiones a la vez no dan intentos extra.
  const limitKey = `2fa:${userId}`;
  const limit = await consumeRateLimit(limitKey, MAX_ATTEMPTS, ATTEMPT_WINDOW_MS);
  if (!limit.allowed) return { status: "error", message: `Demasiados intentos. Intenta de nuevo en ${Math.ceil(limit.retryAfterSec / 60)} minutos.` };
  const passed = async (): Promise<{ status: "ok" }> => {
    await prisma.rateLimit.deleteMany({ where: { key: `rl:${limitKey}` } }).catch(() => {});
    return { status: "ok" };
  };
  const wrong: FactorMessage = { status: "error", message: "El código no coincide. Escribe el que se ve ahora en tu app; cambia cada 30 segundos." };

  if (!enrolled) {
    const setup = input.setupToken ? readSetup(input.setupToken, userId) : null;
    if (!setup) return startSetup(userId, user.email, "Pasó mucho tiempo. Escanea este código nuevo.");
    const step = matchTotp(setup.secret, code);
    if (step === null) return wrong;
    // Solo si sigue vacío: dos altas a la vez no se pisan.
    const saved = await prisma.user.updateMany({
      where: { id: userId, totpSecret: null },
      data: {
        totpSecret: encrypt(setup.secret),
        totpEnabledAt: new Date(),
        totpLastStep: step,
        totpBackupCodes: setup.backupCodes.map((c) => sha256(normalizeBackupCode(c))),
      },
    });
    if (!saved.count) return { status: "error", message: "Tu cuenta ya tenía una app registrada. Vuelve y entra de nuevo." };
    await audit({ actorId: userId, action: "auth.2fa_enabled", entityType: "User", entityId: userId, ipAddress: ip });
    return passed();
  }

  if (/^\d{6}$/.test(code)) {
    let secret: string;
    try {
      secret = decrypt(enrolled);
    } catch {
      // Se cifró con otro NEXTAUTH_SECRET: nadie puede revisarlo, así que no se deja pasar.
      console.error("[2fa] no se pudo leer la clave guardada; ¿cambió NEXTAUTH_SECRET?", userId);
      return { status: "error", message: "No pudimos revisar tu código. Pide a tu administrador que restablezca tu app de códigos." };
    }
    const step = matchTotp(secret, code);
    if (step === null) return wrong;
    // Cada código abre una sola sesión, aunque llegue varias veces a la vez.
    const used = await prisma.user.updateMany({
      where: { id: userId, totpSecret: enrolled, OR: [{ totpLastStep: null }, { totpLastStep: { lt: step } }] },
      data: { totpLastStep: step },
    });
    return used.count ? passed() : { status: "error", message: "Ese código ya se usó. Espera a que tu app muestre el siguiente." };
  }

  const hash = sha256(normalizeBackupCode(code));
  const spent = await prisma.$executeRaw`UPDATE ${table("User")} SET "totpBackupCodes" = array_remove("totpBackupCodes", ${hash}) WHERE "id" = ${userId} AND ${hash} = ANY("totpBackupCodes")`;
  if (!spent) return { status: "error", message: "Ese código de respaldo no es válido o ya se usó." };
  await audit({ actorId: userId, action: "auth.2fa_backup_used", entityType: "User", entityId: userId, ipAddress: ip });
  return passed();
}
