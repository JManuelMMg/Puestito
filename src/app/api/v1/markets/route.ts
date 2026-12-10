import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ok, fail, parseBody, requirePermissionFromRequest } from "@/lib/api";
import { audit } from "@/lib/audit";
import { verifyCsrf } from "@/lib/security";

export const dynamic = "force-dynamic";

const createSchema = z.object({
  organizationId: z.string(),
  name: z.string().min(2).max(120),
  description: z.string().max(500).optional(),
  address: z.string().max(300).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  imageUrl: z.string().url().optional().or(z.literal("")),
  hours: z.record(z.string(), z.object({ open: z.string(), close: z.string() })).optional(),
  settings: z.record(z.string(), z.unknown()).optional(),
});

export async function GET(req: NextRequest) {
  const auth = await requirePermissionFromRequest(req, "market:read");
  if ("response" in auth) return auth.response;
  const { principal } = auth;

  const orgId = req.nextUrl.searchParams.get("organizationId");
  const where = principal.isSuperAdmin
    ? orgId ? { organizationId: orgId } : {}
    : {
        OR: [
          { members: { some: { userId: principal.userId } } },
          { organization: { members: { some: { userId: principal.userId } } } },
        ],
      };

  const markets = await prisma.market.findMany({
    where,
    include: {
      organization: { select: { id: true, name: true, slug: true } },
      _count: { select: { stalls: true } },
    },
    orderBy: { createdAt: "desc" },
  });
  return ok({ markets });
}

export async function POST(req: NextRequest) {
  const auth = await requirePermissionFromRequest(req, "market:write");
  if ("response" in auth) return auth.response;

  // Verificar CSRF token
  const csrfError = verifyCsrf(req, auth.principal.userId);
  if (csrfError) return csrfError;

  const { data, error } = await parseBody(req, createSchema);
  if (error) return error;

  // Verificar que el usuario pertenece a la organización (salvo super admin)
  if (!auth.principal.isSuperAdmin) {
    const member = await prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: {
          organizationId: data.organizationId,
          userId: auth.principal.userId,
        },
      },
    });
    if (!member) return fail("No perteneces a esa organización", 403);
  }

  const market = await prisma.market.create({
    data: {
      organizationId: data.organizationId,
      name: data.name,
      description: data.description,
      address: data.address,
      latitude: data.latitude,
      longitude: data.longitude,
      imageUrl: data.imageUrl || null,
      hours: data.hours as object,
      settings: data.settings as object,
    },
    include: { organization: true },
  });

  await prisma.marketMember.create({
    data: { marketId: market.id, userId: auth.principal.userId, role: "MARKET_ADMIN" },
  });

  await audit({
    actorId: auth.principal.userId,
    organizationId: data.organizationId,
    marketId: market.id,
    action: "market.create",
    entityType: "Market",
    entityId: market.id,
  });
  return ok({ market }, { status: 201 });
}
