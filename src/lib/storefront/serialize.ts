import { Decimal } from "@prisma/client/runtime/library";
import { productImageFallback } from "@/lib/store/shared";
import type { StoreProduct } from "./queries";

export type StorefrontProduct = {
  id: string;
  name: string;
  description: string | null;
  imageUrl: string | null;
  price: number;
  promoPrice: number | null;
  unitPrice: number;
  unit: string;
  /** Contenido de cada pieza ("600 ml") y piezas por paquete, si el vendedor los capturó. */
  content: string | null;
  packSize: number | null;
  inStock: boolean;
  stock: number | null;
  stall: { id: string; number: string; name: string; market: { id: string; name: string } | null } | null;
  category: { id: string; name: string } | null;
  variants: { id: string; name: string; sku: string | null; price: number }[];
  reviewCount: number;
  ratingAvg: number | null;
};

function num(d: Decimal | number | string | null | undefined): number {
  return d == null ? 0 : Number(d);
}

export function toStorefrontProduct(p: StoreProduct & { ratingAvg?: number | null }): StorefrontProduct {
  const stock =
    p.trackStock && p.inventory
      ? num(p.inventory.quantity) - num(p.inventory.reserved)
      : null;
  const promo = p.promoPrice != null && num(p.promoPrice) < num(p.price) ? num(p.promoPrice) : null;
  return {
    id: p.id,
    name: p.name,
    description: p.description,
    imageUrl: p.imageUrl ?? productImageFallback(p.id),
    price: num(p.price),
    promoPrice: promo,
    unitPrice: promo ?? num(p.price),
    unit: p.unit,
    content: p.content ?? null,
    packSize: p.packSize ?? null,
    inStock: stock == null ? true : stock > 0,
    stock,
    stall: p.stall
      ? {
          id: p.stall.id,
          number: p.stall.number,
          name: p.stall.name,
          market: p.stall.market ?? null,
        }
      : null,
    category: p.category ?? null,
    variants: (p.variants ?? []).map((v) => ({
      id: v.id,
      name: v.name,
      sku: v.sku,
      price: num(v.price),
    })),
    reviewCount: p._count?.reviews ?? 0,
    ratingAvg: p.ratingAvg ?? null,
  };
}
