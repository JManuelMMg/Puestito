import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ok, fail, parseBody, requirePermissionFromRequest, canAccessStall } from "@/lib/api";
import { audit } from "@/lib/audit";
import { verifyCsrf } from "@/lib/security";

export const dynamic = "force-dynamic";

const schema = z.object({
  stallId: z.string(),
  name: z.string().trim().min(1).max(120),
  phone: z.string().trim().max(20).optional(),
  notes: z.string().trim().max(500).optional(),
});

export async function GET(req: NextRequest) {
  const auth = await requirePermissionFromRequest(req, "sale:read");
  if ("response" in auth) return auth.response;

  const stallId = req.nextUrl.searchParams.get("stallId");
  const q = req.nextUrl.searchParams.get("q");

  // Validar acceso al stallId si se proporciona
  if (stallId && !canAccessStall(auth.principal, stallId)) {
    return fail("Sin acceso a ese puesto", 403);
  }

  const customers = await prisma.customer.findMany({
    where: {
      ...(stallId ? { stallId } : {}),
      ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { phone: { contains: q } }] } : {}),
      // Scoping: merchants solo ven sus clientes
      ...(!auth.principal.isSuperAdmin &&
      !auth.principal.roles.some((r) => ["SUPER_ADMIN", "ORGANIZATION_ADMIN", "MARKET_ADMIN", "MARKET_SUPERVISOR", "ANALYST"].includes(r))
        ? { stallId: { in: auth.principal.stallIds } }
        : {}),
    },
    include: { _count: { select: { sales: true } } },
    orderBy: { name: "asc" },
    take: 200,
  });
  return ok({ customers });
}

export async function POST(req: NextRequest) {
  const auth = await requirePermissionFromRequest(req, "sale:write");
  if ("response" in auth) return auth.response;

  // Verificar CSRF token
  const csrfError = verifyCsrf(req, auth.principal.userId);
  if (csrfError) return csrfError;

  const { data, error } = await parseBody(req, schema);
  if (error) return error;

  // Validar acceso al stallId
  if (!canAccessStall(auth.principal, data.stallId)) {
    return fail("Sin acceso a ese puesto", 403);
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
