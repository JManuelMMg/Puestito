import { NextRequest } from "next/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { ok, fail, parseBody } from "@/lib/api";
import { checkLoginAttempts, recordFailedAttempt, recordSuccessfulAttempt } from "@/lib/rate-limit";
import { createMobileAccessToken, createMobileRefreshToken, getMobilePrincipal } from "@/lib/jwt";
import { permissionsForRoles } from "@/lib/authz";

const schema = z.object({
  email: z.string().email().max(255),
  password: z.string().min(8).max(100),
});

/** POST /api/v1/auth/login — Login móvil, devuelve accessToken (JWT) + refreshToken (opaco) */
export async function POST(req: NextRequest) {
  const { data, error } = await parseBody(req, schema);
  if (error) return error;

  const email = data.email.toLowerCase().trim();

  // Rate limiting por email/IP
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
             req.headers.get("x-real-ip") ||
             "unknown";
  const rateKey = `login:${email}:${ip}`;
  const rateCheck = checkLoginAttempts(rateKey);
  if (!rateCheck.allowed) {
    const remainingSec = Math.ceil((rateCheck.blockedUntil! - Date.now()) / 1000);
    return fail(`Demasiados intentos. Intenta de nuevo en ${remainingSec} segundos.`, 429);
  }

  const user = await prisma.user.findUnique({
    where: { email },
    include: { roles: true },
  });

  if (!user || !user.isActive) {
    recordFailedAttempt(rateKey);
    return fail("Credenciales inválidas", 401);
  }

  const valid = await bcrypt.compare(data.password, user.passwordHash);
  if (!valid) {
    recordFailedAttempt(rateKey);
    return fail("Credenciales inválidas", 401);
  }

  // Login exitoso
  recordSuccessfulAttempt(rateKey);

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