import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ok, fail, parseBody } from "@/lib/api";
import { clientIp } from "@/lib/rate-limit";
import { loginBlockedFor, loginFailed, loginSucceeded, passwordMatches } from "@/lib/login-guard";
import { createMobileAccessToken, createMobileRefreshToken, getMobilePrincipal } from "@/lib/jwt";
import { permissionsForRoles } from "@/lib/authz";
import { secondFactor } from "@/lib/second-factor";

const schema = z.object({
  email: z.string().email().max(255),
  password: z.string().min(8).max(100),
  // Segundo paso (administradores y vendedores): código de su app.
  code: z.string().max(20).optional(),
});

/** POST /api/v1/auth/login — Login móvil, devuelve accessToken (JWT) + refreshToken (opaco) */
export async function POST(req: NextRequest) {
  const { data, error } = await parseBody(req, schema);
  if (error) return error;

  const email = data.email.toLowerCase().trim();

  // Bloqueo por cuenta y por IP (compartido entre instancias del servidor)
  const ip = clientIp(req);
  const blockedFor = await loginBlockedFor(email, ip);
  if (blockedFor) {
    return fail(`Demasiados intentos. Intenta de nuevo en ${Math.ceil(blockedFor / 60)} minutos.`, 429);
  }

  // Una sola consulta igual exista o no el correo (no revela por tiempo qué correos existen).
  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, passwordHash: true, isActive: true },
  });

  // Siempre se compara (contra un hash falso si no hay usuario): no revela qué correos existen.
  const valid = await passwordMatches(data.password, user?.isActive ? user.passwordHash : null);
  if (!user || !valid) {
    await loginFailed(email, ip);
    return fail("Credenciales inválidas", 401);
  }

  // Contraseña correcta: falta el código. La app repite la petición con `code`. El alta de la app de códigos se hace en la web.
  const factor = await secondFactor(user.id, { code: data.code }, ip);
  if (factor.status === "setup") return fail("Primero entra a Puestito desde el navegador para activar tu app de códigos.", 401, { setupRequired: true });
  if (factor.status !== "ok") return fail(factor.status === "error" ? factor.message : "Escribe el código de tu app de códigos", 401, { codeRequired: true });

  await loginSucceeded(email);

  const principal = await getMobilePrincipal(user.id);
  if (!principal) {
    return fail("Error obteniendo permisos", 500);
  }

  const accessToken = await createMobileAccessToken(principal);
  const { token: refreshToken, expiresAt } = await createMobileRefreshToken(user.id);

  const permissions = Array.from(permissionsForRoles(principal.roles));

  return ok({
    accessToken,
    refreshToken,
    refreshTokenExpiresAt: expiresAt.toISOString(),
    user: {
      id: principal.userId,
      email: principal.email,
      name: principal.name,
      roles: principal.roles,
      permissions,
      stallIds: principal.stallIds,
      marketIds: principal.marketIds,
      organizationIds: principal.organizationIds,
      isSuperAdmin: principal.isSuperAdmin,
    },
  });
}