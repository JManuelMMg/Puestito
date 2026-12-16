/**
 * Verificación en dos pasos OPCIONAL: contraseña + código de una app autenticadora.
 * Cada quien la activa o la quita en su cuenta (Ajustes / Panel). Sin activarla, se entra solo con contraseña.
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
export function startSetup(userId: string, email: string) {
  const secret = newSecret();
  const backupCodes = newBackupCodes();
  const setup: Setup = { t: "2fa-setup", userId, secret, backupCodes, expires: Date.now() + SETUP_TTL_MS };
  return { secret, uri: otpauthUri(secret, email), backupCodes, setupToken: encrypt(JSON.stringify(setup)) };
}

function readSetup(token: string, userId: string): Setup | null {
  try {
    const s = JSON.parse(decrypt(token)) as Setup;
    return s.t === "2fa-setup" && s.userId === userId && s.expires > Date.now() ? s : null;
  } catch {
    return null;
  }
}

const WRONG = "El código no coincide. Escribe el que se ve ahora en tu app; cambia cada 30 segundos.";
type Result = { status: "ok" } | { status: "error"; message: string };
const no = (message: string): Result => ({ status: "error", message });

/** El intento se cuenta ANTES de revisar: muchas peticiones a la vez no dan intentos extra. */
async function limited(userId: string, check: () => Promise<Result>): Promise<Result> {
  const key = `2fa:${userId}`;
  const limit = await consumeRateLimit(key, MAX_ATTEMPTS, ATTEMPT_WINDOW_MS);
  if (!limit.allowed) return no(`Demasiados intentos. Intenta de nuevo en ${Math.ceil(limit.retryAfterSec / 60)} minutos.`);
  const r = await check();
  if (r.status === "ok") await prisma.rateLimit.deleteMany({ where: { key: `rl:${key}` } }).catch(() => {});
  return r;
}

/** Termina el alta: con un código correcto, la app queda registrada en la cuenta. */
export function confirmSetup(userId: string, setupToken: string, rawCode: string, ip: string): Promise<Result> {
  return limited(userId, async () => {
    const setup = readSetup(setupToken, userId);
    if (!setup) return no("Pasó mucho tiempo. Cancela y empieza de nuevo.");
    const step = matchTotp(setup.secret, rawCode.replace(/\s/g, ""));
    if (step === null) return no(WRONG);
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
    if (!saved.count) return no("Tu cuenta ya tenía la verificación activada.");
    await audit({ actorId: userId, action: "auth.2fa_enabled", entityType: "User", entityId: userId, ipAddress: ip });
    return { status: "ok" };
  });
}

/** Revisa (y gasta) un código de la app o de respaldo contra la clave guardada. */
function checkCode(userId: string, enrolled: string, rawCode: string, ip: string): Promise<Result> {
  return limited(userId, async () => {
    const code = rawCode.replace(/\s/g, "");
    if (/^\d{6}$/.test(code)) {
      let secret: string;
      try {
        secret = decrypt(enrolled);
      } catch {
        // Se cifró con otro NEXTAUTH_SECRET: nadie puede revisarlo, así que no se deja pasar.
        console.error("[2fa] no se pudo leer la clave guardada; ¿cambió NEXTAUTH_SECRET?", userId);
        return no("No pudimos revisar tu código. Usa un código de respaldo.");
      }
      const step = matchTotp(secret, code);
      if (step === null) return no(WRONG);
      // Cada código sirve una sola vez, aunque llegue varias veces a la vez.
      const used = await prisma.user.updateMany({
        where: { id: userId, totpSecret: enrolled, OR: [{ totpLastStep: null }, { totpLastStep: { lt: step } }] },
        data: { totpLastStep: step },
      });
      return used.count ? { status: "ok" } : no("Ese código ya se usó. Espera a que tu app muestre el siguiente.");
    }
    const hash = sha256(normalizeBackupCode(code));
    const spent = await prisma.$executeRaw`UPDATE ${table("User")} SET "totpBackupCodes" = array_remove("totpBackupCodes", ${hash}) WHERE "id" = ${userId} AND ${hash} = ANY("totpBackupCodes")`;
    if (!spent) return no("Ese código de respaldo no es válido o ya se usó.");
    await audit({ actorId: userId, action: "auth.2fa_backup_used", entityType: "User", entityId: userId, ipAddress: ip });
    return { status: "ok" };
  });
}

const enrolledSecret = async (userId: string) =>
  (await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { totpSecret: true } })).totpSecret;

/** Al entrar: se llama SOLO después de validar la contraseña. Únicamente "ok" deja entrar. */
export async function secondFactor(userId: string, code: string | undefined, ip: string): Promise<{ status: "ok" } | FactorMessage> {
  if (process.env.TWO_FACTOR === "off") return { status: "ok" };
  const enrolled = await enrolledSecret(userId);
  if (!enrolled) return { status: "ok" }; // no la activó
  return code?.trim() ? checkCode(userId, enrolled, code, ip) : { status: "code" };
}

/** Quitarla pide un código: quien encuentre la sesión abierta no puede hacerlo. */
export async function disableTwoFactor(userId: string, code: string, ip: string): Promise<Result> {
  const enrolled = await enrolledSecret(userId);
  if (!enrolled) return { status: "ok" };
  const r = await checkCode(userId, enrolled, code, ip);
  if (r.status !== "ok") return r;
  await prisma.user.update({ where: { id: userId }, data: { totpSecret: null, totpEnabledAt: null, totpLastStep: null, totpBackupCodes: [] } });
  await audit({ actorId: userId, action: "auth.2fa_disabled", entityType: "User", entityId: userId, ipAddress: ip });
  return r;
}
