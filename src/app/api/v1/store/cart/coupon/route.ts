import { NextRequest } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ok, fail, parseBody } from "@/lib/api";
import { getOrCreateCart, requireBuyerOrGuest } from "@/lib/store/shared";
import { loadCart, serializeCart, itemUnitPrice } from "@/lib/store/cart";
import { findActiveCoupon, couponDiscount } from "@/lib/store/coupons";
import { clientIp, consumeRateLimit, tooManyRequests } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const couponSchema = z.object({ code: z.string().trim().min(3).max(40) });

async function subtotalOf(cartId: string): Promise<{ cart: NonNullable<Awaited<ReturnType<typeof loadCart>>>; subtotal: Prisma.Decimal; stallIds: string[] } | null> {
  const cart = await loadCart(cartId);
  if (!cart || cart.items.length === 0) return null;
  const subtotal = cart.items.reduce(
    (acc, i) => acc.plus(itemUnitPrice(i).times(i.quantity)),
    new Prisma.Decimal(0),
  );
  const stallIds = [...new Set(cart.items.map((i) => i.product.stallId))];
  return { cart, subtotal, stallIds };
}

/** POST /api/v1/store/cart/coupon — valida y aplica cupón al carrito. */
export async function POST(req: NextRequest) {
  const rl = await consumeRateLimit(`coupon:${clientIp(req)}`, 10, 900000);
  if (!rl.allowed) return tooManyRequests(rl.retryAfterSec, "Demasiados cupones probados. Espera unos minutos.");
  const ctx = await getOrCreateCart(req);
  const err = requireBuyerOrGuest(ctx);
  if (err) return err;

  const { data, error } = await parseBody(req, couponSchema);
  if (error) return error;

  const loaded = await subtotalOf(ctx!.cart.id);
  if (!loaded) return fail("El carrito está vacío", 422);

  const coupon = await findActiveCoupon(data.code);
  if (!coupon) return fail("Cupón no válido o expirado", 422);
  if (coupon.stallId && !loaded.stallIds.includes(coupon.stallId)) {
    return fail("Este cupón no aplica a los productos de tu carrito", 422);
  }
  const discount = couponDiscount(coupon, loaded.subtotal);
  if (discount.lessThanOrEqualTo(0)) {
    return fail("Este cupón no aplica a tu compra actual", 422);
  }

  await prisma.storeCart.update({
    where: { id: ctx!.cart.id },
    data: { couponCode: coupon.code },
  });

  return ok({
    coupon: { code: coupon.code, kind: coupon.kind, value: Number(coupon.value), discount: Number(discount) },
    cart: serializeCart(await loadCart(ctx!.cart.id)),
  });
}

/** DELETE /api/v1/store/cart/coupon — quita el cupón. */
export async function DELETE(req: NextRequest) {
  const ctx = await getOrCreateCart(req);
  const err = requireBuyerOrGuest(ctx);
  if (err) return err;

  await prisma.storeCart.update({
    where: { id: ctx!.cart.id },
    data: { couponCode: null },
  });
  return ok({ cart: serializeCart(await loadCart(ctx!.cart.id)) });
}
