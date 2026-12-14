import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { fail } from "@/lib/api";
import { getPrincipalFromRequest } from "@/lib/api";
import type { PuestitoPrincipal } from "@/lib/authz";

/** Token opaco que el cliente genera para carritos/pedidos de invitado. */
export const GUEST_HEADER = "x-guest-token";

export function guestTokenFrom(req: NextRequest | Request): string | null {
  const t = req.headers.get(GUEST_HEADER);
  if (!t) return null;
  const clean = t.trim();
  return clean.length >= 8 && clean.length <= 128 ? clean : null;
}

/** Principal autenticado (Bearer móvil o cookie web) o null. */
export async function buyerPrincipal(
  req: NextRequest | Request,
): Promise<PuestitoPrincipal | null> {
  return getPrincipalFromRequest(req);
}

/** Carrito del comprador: por userId si hay sesión, si no por guestToken. */
export async function getOrCreateCart(req: NextRequest | Request) {
  const principal = await buyerPrincipal(req);
  const guestToken = guestTokenFrom(req);
  if (!principal && !guestToken) return null;

  const where = principal
    ? { userId: principal.userId }
    : { guestToken: guestToken! };

  let cart = await prisma.storeCart.findFirst({
    where,
    include: { items: true },
  });
  if (!cart) {
    cart = await prisma.storeCart.create({
      data: {
        userId: principal?.userId ?? null,
        guestToken: principal ? null : guestToken,
      },
      include: { items: true },
    });
  }

  // Comprador autenticado que también trae x-guest-token: fusionar el
  // carrito de invitado dentro del carrito del usuario y eliminarlo.
  // Idempotente — tras la primera fusión el carrito invitado ya no existe.
  if (principal && guestToken) {
    const guestCart = await prisma.storeCart.findFirst({
      where: { guestToken, userId: null },
      include: { items: true },
    });
    if (guestCart && guestCart.id !== cart.id && guestCart.items.length > 0) {
      await prisma.$transaction(async (tx) => {
        for (const item of guestCart.items) {
          const existing = await tx.storeCartItem.findFirst({
            where: {
              cartId: cart!.id,
              productId: item.productId,
              variantId: item.variantId,
            },
          });
          if (existing) {
            await tx.storeCartItem.update({
              where: { id: existing.id },
              data: { quantity: existing.quantity.plus(item.quantity) },
            });
          } else {
            await tx.storeCartItem.create({
              data: {
                cartId: cart!.id,
                productId: item.productId,
                variantId: item.variantId,
                quantity: item.quantity,
              },
            });
          }
        }
        await tx.storeCart.delete({ where: { id: guestCart.id } });
      });
      cart = await prisma.storeCart.findUniqueOrThrow({
        where: { id: cart.id },
        include: { items: true },
      });
    }
  }

  return { cart, principal, guestToken };
}

export function effectivePrice(product: {
  price: Prisma.Decimal;
  promoPrice: Prisma.Decimal | null;
}): Prisma.Decimal {
  return product.promoPrice != null && product.promoPrice.lessThan(product.price)
    ? product.promoPrice
    : product.price;
}

/** Stock disponible real (quantity - reserved). null = sin control. */
export function availableStock(product: {
  trackStock: boolean;
  inventory?: { quantity: Prisma.Decimal; reserved: Prisma.Decimal } | null;
}): Prisma.Decimal | null {
  if (!product.trackStock || !product.inventory) return null;
  return product.inventory.quantity.minus(product.inventory.reserved);
}

/** Placeholder local por producto cuando no hay imagen propia. */
export function productImageFallback(id: string): string {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return `/image/products/p${(h % 6) + 1}.png`;
}

export function serializeProduct(p: {
  id: string;
  sku: string | null;
  name: string;
  trackStock: boolean;
  description: string | null;
  imageUrl: string | null;
  price: Prisma.Decimal;
  promoPrice: Prisma.Decimal | null;
  unit: string;
  content?: string | null;
  packSize?: number | null;
  status: string;
  stall?: {
    id: string;
    number: string;
    name: string;
    market?: { id: string; name: string } | null;
  } | null;
  category?: { id: string; name: string } | null;
  inventory?: { quantity: Prisma.Decimal; reserved: Prisma.Decimal } | null;
  variants?: { id: string; name: string; sku: string | null; price: Prisma.Decimal }[];
  _count?: { reviews?: number };
  ratingAvg?: number | null;
}) {
  const stock = availableStock(p);
  return {
    id: p.id,
    sku: p.sku,
    name: p.name,
    description: p.description,
    imageUrl: p.imageUrl ?? productImageFallback(p.id),
    price: Number(p.price),
    promoPrice: p.promoPrice != null ? Number(p.promoPrice) : null,
    unitPrice: Number(effectivePrice(p)),
    unit: p.unit,
    content: p.content ?? null,
    packSize: p.packSize ?? null,
    status: p.status,
    inStock: stock == null ? true : stock.greaterThan(0),
    stock: stock != null ? Number(stock) : null,
    stall: p.stall
      ? { id: p.stall.id, number: p.stall.number, name: p.stall.name, market: p.stall.market ?? null }
      : null,
    category: p.category ?? null,
    variants: (p.variants ?? []).map((v) => ({
      id: v.id,
      name: v.name,
      sku: v.sku,
      price: Number(v.price),
    })),
    reviewCount: p._count?.reviews ?? 0,
    ratingAvg: p.ratingAvg ?? null,
  };
}

export function requireBuyerOrGuest(
  ctx: { cart: unknown } | null,
): NextResponse | null {
  if (!ctx) return fail("Se requiere sesión o x-guest-token", 401);
  return null;
}
