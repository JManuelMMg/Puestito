import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ok, fail, parseBody, requirePrincipalFromRequest } from "@/lib/api";
import { verifyCsrf } from "@/lib/security";
import { clientIp } from "@/lib/rate-limit";
import { loginBlockedFor, loginFailed, passwordMatches } from "@/lib/login-guard";
import { confirmSetup, disableTwoFactor, startSetup } from "@/lib/second-factor";

export const dynamic = "force-dynamic";

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("start"), password: z.string().min(1).max(200) }),
  z.object({ action: z.literal("confirm"), setupToken: z.string().min(1).max(1000), code: z.string().min(6).max(20) }),
  z.object({ action: z.literal("disable"), code: z.string().min(6).max(20) }),
]);

/** GET /api/v1/two-factor — ¿la cuenta de la sesión tiene activada la verificación en dos pasos? */
export async function GET(req: Request) {
  const auth = await requirePrincipalFromRequest(req);
  if ("response" in auth) return auth.response;
  if (auth.principal.helperMode) return fail("En modo ayudante no se puede cambiar esto", 403);
  const user = await prisma.user.findUniqueOrThrow({ where: { id: auth.principal.userId }, select: { totpSecret: true, totpBackupCodes: true } });
  return ok({ enabled: Boolean(user.totpSecret), backupCodesLeft: user.totpBackupCodes.length });
}

/**
 * POST /api/v1/two-factor — cada quien la activa o la quita en SU cuenta.
 * start: pide la contraseña y da el QR. confirm: el primer código la activa. disable: pide un código.
 */
export async function POST(req: NextRequest) {
  const auth = await requirePrincipalFromRequest(req);
  if ("response" in auth) return auth.response;
  if (auth.principal.helperMode) return fail("En modo ayudante no se puede cambiar esto", 403);
  const { userId } = auth.principal;
  const csrfError = verifyCsrf(req, userId);
  if (csrfError) return csrfError;
  const { data, error } = await parseBody(req, schema);
  if (error) return error;
  const ip = clientIp(req);

  if (data.action === "start") {
    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true, passwordHash: true, totpSecret: true } });
    if (user.totpSecret) return fail("Ya tienes activada la verificación.", 409);
    // Mismo candado que el login: una sesión abierta no sirve para adivinar la contraseña.
    const blockedFor = await loginBlockedFor(user.email, ip);
    if (blockedFor) return fail(`Demasiados intentos. Intenta de nuevo en ${Math.ceil(blockedFor / 60)} minutos.`, 429);
    if (!(await passwordMatches(data.password, user.passwordHash))) {
      await loginFailed(user.email, ip);
      return fail("Contraseña incorrecta.", 422);
    }
    return ok(startSetup(userId, user.email));
  }

  const r = data.action === "confirm" ? await confirmSetup(userId, data.setupToken, data.code, ip) : await disableTwoFactor(userId, data.code, ip);
  return r.status === "ok" ? ok({ enabled: data.action === "confirm" }) : fail(r.message, 422);
}
