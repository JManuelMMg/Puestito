import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ok, fail, parseBody, requirePermissionFromRequest, canAccessStall } from "@/lib/api";
import { verifyCsrf } from "@/lib/security";

export const dynamic = "force-dynamic";

const movementSchema = z.object({
  productId: z.string(),
  type: z.enum(["ENTRY", "EXIT", "ADJUSTMENT", "MERMA"]),
  quantity: z.number(), // positivo; el signo se deriva del tipo
  reason: z.string().max(300).optional(),
});

/** GET /api/v1/inventory?stallId= — existencias del puesto */
export async function GET(req: NextRequest) {
  const auth = await requirePermissionFromRequest(req, "inventory:read");
  if ("response" in auth) return auth.response;

  const stallId = req.nextUrl.searchParams.get("stallId");

  // Validar acceso al stallId si se proporciona
  if (stallId && !canAccessStall(auth.principal, stallId)) {
    return fail("Sin acceso a ese puesto", 403);
  }

  const items = await prisma.inventory.findMany({
    where: {
      product: stallId ? { stallId } : {},
      // Scoping: merchants solo ven su inventario
      ...(!auth.principal.isSuperAdmin &&
      !auth.principal.roles.some((r) => ["SUPER_ADMIN", "ORGANIZATION_ADMIN", "MARKET_ADMIN", "MARKET_SUPERVISOR", "ANALYST"].includes(r))
        ? { product: { stallId: { in: auth.principal.stallIds } } }
        : {}),
    },
    include: {
      product: {
        select: {
          id: true, name: true, sku: true, unit: true, price: true,
          stockMin: true, status: true, stallId: true,
        },
      },
    },
  });
  return ok({ items });
}

/** POST /api/v1/inventory/movements — entradas, salidas, ajustes, mermas */
export async function POST(req: NextRequest) {
  const auth = await requirePermissionFromRequest(req, "inventory:write");
  if ("response" in auth) return auth.response;

  // Verificar CSRF token
  const csrfError = verifyCsrf(req, auth.principal.userId);
  if (csrfError) return csrfError;

  const { data, error } = await parseBody(req, movementSchema);
  if (error) return error;

  const product = await prisma.product.findUnique({ 
    where: { id: data.productId },
    select: { id: true, stallId: true },
  });
  if (!product) return fail("Producto no encontrado", 404);

  // Validar acceso al stall del producto
  if (!canAccessStall(auth.principal, product.stallId)) {
    return fail("Sin acceso a ese puesto", 403);
  }

  const sign = data.type === "ENTRY" ? 1 : -1;
  const qty = Math.abs(data.quantity) * sign;

  const inventory = await prisma.inventory.upsert({
    where: { productId: product.id },
    create: { productId: product.id, quantity: qty },
    update: { quantity: { increment: qty } },
  });

  await prisma.inventoryMovement.create({
    data: {
      inventoryId: inventory.id,
      type: data.type,
      quantity: qty,
      reason: data.reason,
      createdById: auth.principal.userId,
    },
  });

  return ok({ inventory }, { status: 201 });
}
