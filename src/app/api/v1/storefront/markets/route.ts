import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok } from "@/lib/api";

export const dynamic = "force-dynamic";

/**
 * GET /api/v1/storefront/markets — listado público de mercados activos.
 * Pensado para la app móvil (rol CUSTOMER no tiene market:read).
 */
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
      _count: { select: { stalls: { where: { status: "ACTIVE" } } } },
    },
    orderBy: { name: "asc" },
    take: 100,
  });

  return ok({
    markets: markets.map((m) => ({
      id: m.id,
      name: m.name,
      description: m.description,
      address: m.address,
      latitude: m.latitude?.toString() ?? null,
      longitude: m.longitude?.toString() ?? null,
      imageUrl: m.imageUrl,
      hours: m.hours,
      activeStalls: m._count.stalls,
    })),
  });
}
