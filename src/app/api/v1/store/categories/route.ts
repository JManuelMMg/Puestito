import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok } from "@/lib/api";

export const dynamic = "force-dynamic";

/** GET /api/v1/store/categories — categorías con productos activos. */
export async function GET(req: NextRequest) {
  const marketId = req.nextUrl.searchParams.get("marketId");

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

  return ok({
    categories: categories.map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      marketId: c.marketId,
      productCount: c._count.products,
    })),
  });
}
