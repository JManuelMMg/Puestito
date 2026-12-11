import { NextRequest } from "next/server";
import { ok, fail } from "@/lib/api";
import { getOrCreateCart, requireBuyerOrGuest } from "@/lib/store/shared";
import { computeCheckout, type CheckoutComputation } from "@/lib/store/checkout";

export const dynamic = "force-dynamic";

function serialize(computation: CheckoutComputation) {
  return {
    couponCode: computation.couponCode,
    subtotal: Number(computation.subtotal),
    discount: Number(computation.discount),
    total: Number(computation.total),
    itemCount: computation.itemCount,
    orders: computation.groups.map((g) => ({
      stallId: g.stallId,
      marketId: g.marketId,
      stall: { number: g.stallNumber, name: g.stallName },
      items: g.items.map((i) => ({
        name: i.name,
        quantity: Number(i.quantity),
        unitPrice: Number(i.unitPrice),
        total: Number(i.total),
      })),
      subtotal: Number(g.subtotal),
      discount: Number(g.discount),
      total: Number(g.total),
    })),
  };
}

/** POST /api/v1/store/checkout/preview — totales del carrito sin crear pedido. */
export async function POST(req: NextRequest) {
  const ctx = await getOrCreateCart(req);
  const err = requireBuyerOrGuest(ctx);
  if (err) return err;

  const result = await computeCheckout(ctx!.cart.id);
  if (!result.ok) return fail(result.error, result.status);
  return ok(serialize(result.computation));
}
