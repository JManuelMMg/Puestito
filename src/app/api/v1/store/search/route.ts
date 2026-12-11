import { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ok } from "@/lib/api";
import { serializeProduct } from "@/lib/store/shared";

export const dynamic = "force-dynamic";

/** GET /api/v1/store/search?q= — búsqueda de productos y puestos. */
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q")?.trim() ?? "";
  const take = Math.min(40, Math.max(1, Number(req.nextUrl.searchParams.get("take") ?? 20) || 20));
  if (q.length < 2) return ok({ products: [], stalls: [], query: q });

  const productWhere: Prisma.ProductWhereInput = {
    status: "ACTIVE",
    stall: { status: "ACTIVE", market: { status: "ACTIVE" } },
    OR: [
      { name: { contains: q, mode: "insensitive" } },
      { description: { contains: q, mode: "insensitive" } },
      { sku: { contains: q, mode: "insensitive" } },
    ],
  };

  const [products, stalls] = await Promise.all([
    prisma.product.findMany({
      where: productWhere,
      include: {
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
      },
      orderBy: { name: "asc" },
      take,
    }),
    prisma.stall.findMany({
      where: {
        status: "ACTIVE",
        market: { status: "ACTIVE" },
        OR: [
          { name: { contains: q, mode: "insensitive" } },
          { description: { contains: q, mode: "insensitive" } },
        ],
      },
      select: {
        id: true,
        number: true,
        name: true,
        description: true,
        photoUrl: true,
        market: { select: { id: true, name: true } },
      },
      take: 10,
    }),
  ]);

  return ok({
    query: q,
    products: products.map((p) => serializeProduct(p)),
    stalls,
  });
}
