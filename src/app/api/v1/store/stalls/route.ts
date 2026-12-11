import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok } from "@/lib/api";

export const dynamic = "force-dynamic";

function stallImageFallback(id: string): string {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return `/image/stalls/s${(h % 3) + 1}.png`;
}

/** GET /api/v1/store/stalls?marketId= — puestos activos de un mercado. */
export async function GET(req: NextRequest) {
  const marketId = req.nextUrl.searchParams.get("marketId");
  if (!marketId) return ok({ stalls: [] });

  const stalls = await prisma.stall.findMany({
    where: {
      marketId,
      status: "ACTIVE",
      market: { status: "ACTIVE" },
    },
    select: {
      id: true,
      number: true,
      name: true,
      description: true,
      photoUrl: true,
      promotion: true,
      category: { select: { id: true, name: true } },
      _count: {
        select: {
          products: { where: { status: "ACTIVE" } },
        },
      },
    },
    orderBy: { number: "asc" },
    take: 200,
  });

  return ok({
    stalls: stalls.map((s) => ({
      id: s.id,
      number: s.number,
      name: s.name,
      description: s.description,
      photoUrl: s.photoUrl ?? stallImageFallback(s.id),
      promotion: s.promotion,
      category: s.category,
      productCount: s._count.products,
    })),
  });
}
