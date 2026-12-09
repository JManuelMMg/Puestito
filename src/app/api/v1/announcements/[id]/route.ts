import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, fail, requirePermission } from "@/lib/api";
import { audit } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requirePermission("market:write");
  if ("response" in auth) return auth.response;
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
