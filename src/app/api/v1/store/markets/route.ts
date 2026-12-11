import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok } from "@/lib/api";

export const dynamic = "force-dynamic";

function marketImageFallback(id: string): string {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return `/image/markets/m${(h % 3) + 1}.png`;
}

/** GET /api/v1/store/markets — mercados activos con conteo de puestos/productos. */
export async function GET(_req: NextRequest) {
  const markets = await prisma.market.findMany({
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
      _count: {
        select: {
          stalls: { where: { status: "ACTIVE" } },
          categories: true,
        },
      },
    },
    orderBy: { name: "asc" },
    take: 100,
  });

  // Conteo de productos activos por mercado (stall → market).
  const productCounts = await prisma.product.groupBy({
    by: ["stallId"],
    where: {
      status: "ACTIVE",
      stall: { status: "ACTIVE", market: { status: "ACTIVE" } },
    },
    _count: { _all: true },
  });
  const stallToMarket = await prisma.stall.findMany({
    where: { id: { in: productCounts.map((p) => p.stallId) } },
    select: { id: true, marketId: true },
  });
  const stallMarket = new Map(stallToMarket.map((s) => [s.id, s.marketId]));
  const perMarket = new Map<string, number>();
  for (const pc of productCounts) {
    const mid = stallMarket.get(pc.stallId);
    if (mid) perMarket.set(mid, (perMarket.get(mid) ?? 0) + pc._count._all);
  }

  return ok({
    markets: markets.map((m) => ({
      id: m.id,
      name: m.name,
      description: m.description,
      address: m.address,
      latitude: m.latitude?.toString() ?? null,
      longitude: m.longitude?.toString() ?? null,
      imageUrl: m.imageUrl ?? marketImageFallback(m.id),
      hours: m.hours,
      activeStalls: m._count.stalls,
      categories: m._count.categories,
      productCount: perMarket.get(m.id) ?? 0,
    })),
  });
}
