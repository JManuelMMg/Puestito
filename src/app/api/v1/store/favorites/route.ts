import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, fail } from "@/lib/api";
import { getPrincipalFromRequest } from "@/lib/api";
import { serializeProduct } from "@/lib/store/shared";

export const dynamic = "force-dynamic";

/** GET /api/v1/store/favorites — productos favoritos del comprador. */
export async function GET(req: NextRequest) {
  const principal = await getPrincipalFromRequest(req);
  if (!principal) return fail("No autenticado", 401);

  const favorites = await prisma.userFavorite.findMany({
    where: { userId: principal.userId },
    include: {
      product: {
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
      },
    },
    orderBy: { createdAt: "desc" },
  });

  const ratings = favorites.length
    ? await prisma.productReview.groupBy({
        by: ["productId"],
        where: { productId: { in: favorites.map((f) => f.productId) } },
        _avg: { rating: true },
      })
    : [];
  const ratingMap = new Map(ratings.map((r) => [r.productId, r._avg.rating]));

  return ok({
    favorites: favorites.map((f) => ({
      id: f.id,
      product: serializeProduct({
        ...f.product,
        ratingAvg: ratingMap.get(f.productId) ?? null,
      }),
      createdAt: f.createdAt,
    })),
  });
}
