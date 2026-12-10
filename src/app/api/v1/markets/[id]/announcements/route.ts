import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ok, fail, parseBody, requirePermissionFromRequest, requirePrincipalFromRequest } from "@/lib/api";
import { audit } from "@/lib/audit";
import { verifyCsrf } from "@/lib/security";

export const dynamic = "force-dynamic";

const schema = z.object({
  title: z.string().trim().min(3).max(140),
  body: z.string().trim().min(3).max(2000),
});

/** GET — avisos del mercado (lectura autenticada). */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requirePrincipalFromRequest(req);
  if ("response" in auth) return auth.response;
  const { id } = await params;
  const announcements = await prisma.marketAnnouncement.findMany({
    where: { marketId: id },
    orderBy: { createdAt: "desc" },
    take: 20,
  });
  return ok({ announcements });
}

/** POST — publicar aviso (market:write, con scope de mercado). */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requirePermissionFromRequest(req, "market:write");
  if ("response" in auth) return auth.response;

  // Verificar CSRF token
  const csrfError = verifyCsrf(req, auth.principal.userId);
  if (csrfError) return csrfError;

  const { id } = await params;

  const isAdmin = auth.principal.roles.some((r) =>
    ["SUPER_ADMIN", "ORGANIZATION_ADMIN", "MARKET_ADMIN"].includes(r),
  );
  if (!isAdmin && !auth.principal.marketIds.includes(id)) {
    return fail("Sin acceso a este mercado", 403);
  }

  const { data, error } = await parseBody(req, schema);
  if (error) return error;

  const announcement = await prisma.marketAnnouncement.create({
    data: { marketId: id, title: data.title, body: data.body, createdById: auth.principal.userId },
  });
  await audit({
    actorId: auth.principal.userId,
    action: "announcement.create",
    entityType: "MarketAnnouncement",
    entityId: announcement.id,
    marketId: id,
  });
  return ok({ announcement }, { status: 201 });
}
