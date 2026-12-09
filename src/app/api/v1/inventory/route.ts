import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ok, fail, parseBody, requirePermission } from "@/lib/api";

export const dynamic = "force-dynamic";

const movementSchema = z.object({
  productId: z.string(),
  type: z.enum(["ENTRY", "EXIT", "ADJUSTMENT", "MERMA"]),
  quantity: z.number(), // positivo; el signo se deriva del tipo
  reason: z.string().max(300).optional(),
});

/** GET /api/v1/inventory?stallId= — existencias del puesto */
export async function GET(req: NextRequest) {
  const auth = await requirePermission("inventory:read");
  if ("response" in auth) return auth.response;

  const stallId = req.nextUrl.searchParams.get("stallId");
  const items = await prisma.inventory.findMany({
    where: { product: stallId ? { stallId } : {} },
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
  const auth = await requirePermission("inventory:write");
  if ("response" in auth) return auth.response;
  const { data, error } = await parseBody(req, movementSchema);
  if (error) return error;

  const product = await prisma.product.findUnique({ where: { id: data.productId } });
  if (!product) return fail("Producto no encontrado", 404);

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
