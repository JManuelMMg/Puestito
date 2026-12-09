import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ok, fail, parseBody, requirePermission } from "@/lib/api";
import { audit } from "@/lib/audit";

export const dynamic = "force-dynamic";

const schema = z.object({
  stallId: z.string(),
  name: z.string().trim().min(1).max(120),
  phone: z.string().trim().max(20).optional(),
  notes: z.string().trim().max(500).optional(),
});

export async function GET(req: NextRequest) {
  const auth = await requirePermission("sale:read");
  if ("response" in auth) return auth.response;

  const stallId = req.nextUrl.searchParams.get("stallId");
  const q = req.nextUrl.searchParams.get("q");
  const isScoped = !auth.principal.isSuperAdmin &&
    !auth.principal.roles.some((r) => ["SUPER_ADMIN", "ORGANIZATION_ADMIN", "MARKET_ADMIN", "MARKET_SUPERVISOR", "ANALYST"].includes(r));

  const customers = await prisma.customer.findMany({
    where: {
      ...(stallId ? { stallId } : {}),
      ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { phone: { contains: q } }] } : {}),
      ...(isScoped ? { stallId: { in: auth.principal.stallIds } } : {}),
    },
    include: { _count: { select: { sales: true } } },
    orderBy: { name: "asc" },
    take: 200,
  });
  return ok({ customers });
}

export async function POST(req: NextRequest) {
  const auth = await requirePermission("sale:write");
  if ("response" in auth) return auth.response;

  const { data, error } = await parseBody(req, schema);
  if (error) return error;

  if (
    !auth.principal.isSuperAdmin &&
    auth.principal.stallIds.length > 0 &&
    !auth.principal.stallIds.includes(data.stallId)
  ) {
    return fail("No tienes acceso a ese puesto", 403);
  }

  const customer = await prisma.customer.create({
    data: {
      stallId: data.stallId,
      name: data.name,
      phone: data.phone || null,
      notes: data.notes || null,
    },
  });
  await audit({ actorId: auth.principal.userId, action: "customer.create", entityType: "Customer", entityId: customer.id });
  return ok({ customer }, { status: 201 });
}
