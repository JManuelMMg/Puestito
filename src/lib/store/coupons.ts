import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

const MAX_DISCOUNT_PERCENT = 100;

export async function findActiveCoupon(code: string) {
  const coupon = await prisma.coupon.findUnique({
    where: { code: code.trim().toUpperCase() },
  });
  if (!coupon || !coupon.active) return null;
  const now = new Date();
  if (coupon.startsAt && coupon.startsAt > now) return null;
  if (coupon.expiresAt && coupon.expiresAt < now) return null;
  if (coupon.usageLimit != null && coupon.usedCount >= coupon.usageLimit) return null;
  return coupon;
}

/** Descuento en MXN para un subtotal dado. PERCENT se topa en minSubtotal. */
export function couponDiscount(
  coupon: { kind: "PERCENT" | "FIXED"; value: Prisma.Decimal; minSubtotal: Prisma.Decimal | null },
  subtotal: Prisma.Decimal,
): Prisma.Decimal {
  if (coupon.minSubtotal && subtotal.lessThan(coupon.minSubtotal)) return new Prisma.Decimal(0);
  if (coupon.kind === "PERCENT") {
    const pct = Prisma.Decimal.min(coupon.value, new Prisma.Decimal(MAX_DISCOUNT_PERCENT));
    return subtotal.times(pct).dividedBy(100).toDecimalPlaces(2);
  }
  return Prisma.Decimal.min(coupon.value, subtotal).toDecimalPlaces(2);
}
