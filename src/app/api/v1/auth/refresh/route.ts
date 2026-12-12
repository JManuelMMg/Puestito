import { NextRequest } from "next/server";
import { z } from "zod";
import { ok, fail, parseBody } from "@/lib/api";
import { rotateMobileRefreshToken, createMobileAccessToken, getMobilePrincipal } from "@/lib/jwt";
import { permissionsForRoles } from "@/lib/authz";
import { clientIp, consumeRateLimit, tooManyRequests } from "@/lib/rate-limit";

const schema = z.object({
  refreshToken: z.string().min(1),
});

/** POST /api/v1/auth/refresh — Rotación de refresh token, emite nuevo accessToken + refreshToken */
export async function POST(req: NextRequest) {
  const rl = await consumeRateLimit(`refresh:${clientIp(req)}`, 60, 60000);
  if (!rl.allowed) return tooManyRequests(rl.retryAfterSec);
  const { data, error } = await parseBody(req, schema);
  if (error) return error;

  const rotated = await rotateMobileRefreshToken(data.refreshToken);
  if (!rotated) {
    return fail("Refresh token inválido, expirado o revocado", 401);
  }

  const principal = await getMobilePrincipal(rotated.userId);
  if (!principal) {
    return fail("Usuario no encontrado", 401);
  }

  const accessToken = await createMobileAccessToken(principal);
  const permissions = Array.from(permissionsForRoles(principal.roles));

  return ok({
    accessToken,
    refreshToken: rotated.token,
    refreshTokenExpiresAt: rotated.expiresAt.toISOString(),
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
