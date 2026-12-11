import { NextRequest } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ok, fail, parseBody } from "@/lib/api";
import { getOrCreateCart, requireBuyerOrGuest, availableStock } from "@/lib/store/shared";
import { loadCart, serializeCart } from "@/lib/store/cart";

export const dynamic = "force-dynamic";

const patchSchema = z.object({
  quantity: z.number().positive().max(999),
});

async function ownItem(req: NextRequest, id: string) {
  const ctx = await getOrCreateCart(req);
  const err = requireBuyerOrGuest(ctx);
  if (err) return { error: err } as const;
  const item = await prisma.storeCartItem.findFirst({
    where: { id, cartId: ctx!.cart.id },
    include: { product: { include: { inventory: true, variants: true } } },
  });
  if (!item) return { error: fail("Partida no encontrada", 404) } as const;
  return { ctx, item } as const;
}

/** PATCH /api/v1/store/cart/items/[id] — cambia cantidad (valida stock). */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const found = await ownItem(req, id);
  if ("error" in found) return found.error;

  const { data, error } = await parseBody(req, patchSchema);
  if (error) return error;

  const stock = availableStock(found.item.product);
  if (stock != null && stock.lessThan(new Prisma.Decimal(data.quantity))) {
    return fail(`Solo quedan ${Number(stock)} disponibles`, 422);
  }

  await prisma.storeCartItem.update({
    where: { id },
    data: { quantity: data.quantity },
  });

  const cart = await loadCart(found.ctx!.cart.id);
  return ok({ cart: serializeCart(cart) });
}

/** DELETE /api/v1/store/cart/items/[id] — quita la partida. */
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const found = await ownItem(req, id);
  if ("error" in found) return found.error;

  await prisma.storeCartItem.delete({ where: { id } });
  const cart = await loadCart(found.ctx!.cart.id);
  return ok({ cart: serializeCart(cart) });
}
