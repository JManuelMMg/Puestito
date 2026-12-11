import { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ok } from "@/lib/api";
import { serializeProduct } from "@/lib/store/shared";

export const dynamic = "force-dynamic";

const PRODUCT_INCLUDE = {
  stall: {
    select: {
      id: true,
      number: true,
      name: true,
      market: { select: { id: true, name: true } },
    },
  },
  category: { select: { id: true, name: true } },
  inventory: { select: { quantity: true, reserved: true } },
  variants: true,
  _count: { select: { reviews: true } },
} satisfies Prisma.ProductInclude;

/** GET /api/v1/store/products — catálogo público del marketplace. */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const q = sp.get("q")?.trim();
  const categoryId = sp.get("categoryId");
  const stallId = sp.get("stallId");
  const marketId = sp.get("marketId");
  const onPromo = sp.get("promo") === "1";
  const minPriceRaw = sp.get("minPrice");
  const maxPriceRaw = sp.get("maxPrice");
  const minPrice = minPriceRaw != null ? Number(minPriceRaw) : NaN;
  const maxPrice = maxPriceRaw != null ? Number(maxPriceRaw) : NaN;
  const sort = sp.get("sort") ?? "newest";
  const page = Math.max(1, Number(sp.get("page") ?? 1) || 1);
  const take = Math.min(60, Math.max(1, Number(sp.get("take") ?? 24) || 24));

  const where: Prisma.ProductWhereInput = {
    status: "ACTIVE",
    stall: { status: "ACTIVE", market: { status: "ACTIVE" } },
  };
  if (q) {
    where.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { description: { contains: q, mode: "insensitive" } },
      { sku: { contains: q, mode: "insensitive" } },
    ];
  }
  if (categoryId) where.categoryId = categoryId;
  if (stallId) where.stallId = stallId;
  if (marketId) where.stall = { ...(where.stall as object), marketId } as Prisma.StallWhereInput;
  if (onPromo) where.promoPrice = { not: null };
  if (Number.isFinite(minPrice) || Number.isFinite(maxPrice)) {
    // Rango sobre el precio efectivo: promoPrice cuando existe, si no price.
    const range = (field: "price" | "promoPrice"): Prisma.ProductWhereInput => ({
      [field]: {
        ...(Number.isFinite(minPrice) ? { gte: minPrice } : {}),
        ...(Number.isFinite(maxPrice) ? { lte: maxPrice } : {}),
      },
    });
    where.AND = [
      {
        OR: [
          { promoPrice: null, ...range("price") },
          { AND: [{ promoPrice: { not: null } }, range("promoPrice")] },
        ],
      },
    ];
  }

  const orderBy: Prisma.ProductOrderByWithRelationInput =
    sort === "price_asc"
      ? { price: "asc" }
      : sort === "price_desc"
        ? { price: "desc" }
        : sort === "name"
          ? { name: "asc" }
          : { createdAt: "desc" };

  const [products, total] = await Promise.all([
    prisma.product.findMany({
      where,
      include: PRODUCT_INCLUDE,
      orderBy,
      skip: (page - 1) * take,
      take,
    }),
    prisma.product.count({ where }),
  ]);

  // Rating promedio por producto (una sola consulta agrupada).
  const ids = products.map((p) => p.id);
  const ratings = ids.length
    ? await prisma.productReview.groupBy({
        by: ["productId"],
        where: { productId: { in: ids } },
        _avg: { rating: true },
      })
    : [];
  const ratingMap = new Map(ratings.map((r) => [r.productId, r._avg.rating]));

  return ok({
    products: products.map((p) =>
      serializeProduct({ ...p, ratingAvg: ratingMap.get(p.id) ?? null }),
    ),
    page,
    take,
    total,
    pages: Math.ceil(total / take),
  });
}
