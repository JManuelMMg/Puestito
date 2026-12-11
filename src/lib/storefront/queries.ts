import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

/**
 * Consultas de catálogo para el storefront web (server components).
 * Misma lógica que /api/v1/store/* pero sin HTTP — Prisma directo.
 */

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

export type StoreProduct = Prisma.ProductGetPayload<{ include: typeof PRODUCT_INCLUDE }>;

export function productWhere(filters?: {
  q?: string;
  categoryId?: string;
  stallId?: string;
  marketId?: string;
  promo?: boolean;
}): Prisma.ProductWhereInput {
  const where: Prisma.ProductWhereInput = {
    status: "ACTIVE",
    stall: { status: "ACTIVE", market: { status: "ACTIVE" } },
  };
  if (filters?.q) {
    where.OR = [
      { name: { contains: filters.q, mode: "insensitive" } },
      { description: { contains: filters.q, mode: "insensitive" } },
      { sku: { contains: filters.q, mode: "insensitive" } },
    ];
  }
  if (filters?.categoryId) where.categoryId = filters.categoryId;
  if (filters?.stallId) where.stallId = filters.stallId;
  if (filters?.marketId) {
    where.stall = { ...(where.stall as object), marketId: filters.marketId } as Prisma.StallWhereInput;
  }
  if (filters?.promo) where.promoPrice = { not: null };
  return where;
}

export async function listProducts(opts: {
  q?: string;
  categoryId?: string;
  stallId?: string;
  marketId?: string;
  promo?: boolean;
  sort?: "newest" | "price_asc" | "price_desc" | "name";
  page?: number;
  take?: number;
}) {
  const page = Math.max(1, opts.page ?? 1);
  const take = Math.min(60, Math.max(1, opts.take ?? 24));
  const where = productWhere(opts);
  const orderBy: Prisma.ProductOrderByWithRelationInput =
    opts.sort === "price_asc"
      ? { price: "asc" }
      : opts.sort === "price_desc"
        ? { price: "desc" }
        : opts.sort === "name"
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

  const ids = products.map((p) => p.id);
  const ratings = ids.length
    ? await prisma.productReview.groupBy({
        by: ["productId"],
        where: { productId: { in: ids } },
        _avg: { rating: true },
      })
    : [];
  const ratingMap = new Map(ratings.map((r) => [r.productId, r._avg.rating]));

  return {
    products: products.map((p) => ({ ...p, ratingAvg: ratingMap.get(p.id) ?? null })),
    page,
    take,
    total,
    pages: Math.ceil(total / take),
  };
}

export async function getProduct(id: string) {
  const product = await prisma.product.findFirst({
    where: {
      id,
      status: "ACTIVE",
      stall: { status: "ACTIVE", market: { status: "ACTIVE" } },
    },
    include: {
      ...PRODUCT_INCLUDE,
      stall: {
        select: {
          id: true,
          number: true,
          name: true,
          description: true,
          photoUrl: true,
          promotion: true,
          latitude: true,
          longitude: true,
          market: { select: { id: true, name: true, address: true } },
        },
      },
    },
  });
  if (!product) return null;
  const agg = await prisma.productReview.groupBy({
    by: ["productId"],
    where: { productId: product.id },
    _avg: { rating: true },
  });
  return { ...product, ratingAvg: agg[0]?._avg.rating ?? null };
}

export async function listCategories(marketId?: string) {
  const categories = await prisma.marketCategory.findMany({
    where: {
      ...(marketId ? { marketId } : {}),
      products: {
        some: {
          status: "ACTIVE",
          stall: { status: "ACTIVE", market: { status: "ACTIVE" } },
        },
      },
    },
    select: {
      id: true,
      name: true,
      slug: true,
      marketId: true,
      _count: {
        select: {
          products: {
            where: {
              status: "ACTIVE",
              stall: { status: "ACTIVE", market: { status: "ACTIVE" } },
            },
          },
        },
      },
    },
    orderBy: { name: "asc" },
  });
  return categories.map((c) => ({ ...c, productCount: c._count.products }));
}

export async function listMarkets() {
  return prisma.market.findMany({
    where: { status: "ACTIVE" },
    select: {
      id: true,
      name: true,
      description: true,
      address: true,
      latitude: true,
      longitude: true,
      imageUrl: true,
      hours: true,
      _count: { select: { stalls: { where: { status: "ACTIVE" } } } },
    },
    orderBy: { name: "asc" },
    take: 100,
  });
}

export async function searchStore(q: string, take = 20) {
  if (q.trim().length < 2) return { products: [], stalls: [] };
  const where = productWhere({ q: q.trim() });
  const [products, stalls] = await Promise.all([
    prisma.product.findMany({ where, include: PRODUCT_INCLUDE, take }),
    prisma.stall.findMany({
      where: {
        status: "ACTIVE",
        market: { status: "ACTIVE" },
        OR: [
          { name: { contains: q.trim(), mode: "insensitive" } },
          { description: { contains: q.trim(), mode: "insensitive" } },
        ],
      },
      select: {
        id: true,
        number: true,
        name: true,
        photoUrl: true,
        market: { select: { id: true, name: true } },
      },
      take: 10,
    }),
  ]);
  return { products, stalls };
}
