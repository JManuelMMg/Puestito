import { NextRequest } from "next/server";
import { ok, fail } from "@/lib/api";
import { verifyMobileAccessToken } from "@/lib/jwt";
import { getMobilePrincipal } from "@/lib/jwt";
import { permissionsForRoles } from "@/lib/authz";

/** GET /api/v1/auth/me — Perfil completo del usuario autenticado (Bearer token) */
export async function GET(req: NextRequest) {
  const authHeader = req.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return fail("Authorization header requerido: Bearer <token>", 401);
  }

  const token = authHeader.slice(7);
  const payload = await verifyMobileAccessToken(token);
  if (!payload || payload.type !== "access") {
    return fail("Token inválido o expirado", 401);
  }

  const principal = await getMobilePrincipal(payload.sub);
  if (!principal) {
    return fail("Usuario no encontrado", 401);
  }

  const permissions = Array.from(permissionsForRoles(principal.roles));

  return ok({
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