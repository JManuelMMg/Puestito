import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { effectivePrice, availableStock, productImageFallback } from "@/lib/store/shared";
import { isWeighed } from "@/lib/units";

const CART_INCLUDE = {
  items: {
    include: {
      product: {
        include: {
          stall: { select: { id: true, number: true, name: true } },
          inventory: { select: { quantity: true, reserved: true } },
          variants: true,
        },
      },
      variant: true,
    },
  },
} satisfies Prisma.StoreCartInclude;

type CartWithItems = Prisma.StoreCartGetPayload<{ include: typeof CART_INCLUDE }>;

/** Precio vigente de una partida: variante > promoPrice > price. */
export function itemUnitPrice(item: {
  variant?: { price: Prisma.Decimal } | null;
  product: { price: Prisma.Decimal; promoPrice: Prisma.Decimal | null };
}): Prisma.Decimal {
  if (item.variant) return item.variant.price;
  return effectivePrice(item.product);
}

export async function loadCart(cartId: string) {
  return prisma.storeCart.findUnique({ where: { id: cartId }, include: CART_INCLUDE });
}

export function serializeCart(cart: CartWithItems | null) {
  if (!cart) {
    return { items: [], subtotal: 0, itemCount: 0, couponCode: null };
  }

  const items = cart.items
    .filter((i) => i.product.status === "ACTIVE")
    .map((i) => {
      const unit = itemUnitPrice(i);
      const qty = new Prisma.Decimal(i.quantity);
      const stock = availableStock(i.product);
      return {
        id: i.id,
        productId: i.productId,
        variantId: i.variantId,
        name: i.product.name,
        imageUrl: i.product.imageUrl ?? productImageFallback(i.productId),
        variantName: i.variant?.name ?? null,
        unit,
        /** Unidad de venta (PIECE, KILOGRAM…): por kilo se pide en fracciones. */
        saleUnit: i.product.unit,
        unitPrice: Number(unit),
        quantity: Number(qty),
        total: Number(unit.times(qty).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP)),
        inStock: stock == null ? true : stock.greaterThanOrEqualTo(qty),
        stock: stock != null ? Number(stock) : null,
        stall: i.product.stall,
      };
    });

  const subtotal = items.reduce(
    (acc, i) => acc.plus(new Prisma.Decimal(i.total)),
    new Prisma.Decimal(0),
  );

  return {
    id: cart.id,
    couponCode: cart.couponCode,
    items,
    subtotal: Number(subtotal),
    // Un producto por kilo cuenta como una partida, no como "1.5 productos".
    itemCount: items.reduce((n, i) => n + (isWeighed(i.saleUnit) ? 1 : i.quantity), 0),
  };
}
