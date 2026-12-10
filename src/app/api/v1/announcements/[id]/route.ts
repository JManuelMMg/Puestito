import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, fail, requirePermissionFromRequest } from "@/lib/api";
import { audit } from "@/lib/audit";
import { verifyCsrf } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requirePermissionFromRequest(req, "market:write");
  if ("response" in auth) return auth.response;

  // Verificar CSRF token
  const csrfError = verifyCsrf(req, auth.principal.userId);
  if (csrfError) return csrfError;

  const { id } = await params;

  const announcement = await prisma.marketAnnouncement.findUnique({ where: { id } });
  if (!announcement) return fail("Aviso no encontrado", 404);

  const isAdmin = auth.principal.roles.some((r) =>
    ["SUPER_ADMIN", "ORGANIZATION_ADMIN", "MARKET_ADMIN"].includes(r),
  );
  if (!isAdmin && !auth.principal.marketIds.includes(announcement.marketId)) {
    return fail("Sin acceso a este mercado", 403);
  }

  await prisma.marketAnnouncement.delete({ where: { id } });
  await audit({
    actorId: auth.principal.userId,
    action: "announcement.delete",
    entityType: "MarketAnnouncement",
    entityId: id,
    marketId: announcement.marketId,
  });
  return ok({ deleted: true });
}
