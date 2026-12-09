import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, fail } from "@/lib/api";

export const dynamic = "force-dynamic";

/**
 * GET /api/v1/markets/[id]/stalls-map
 * Datos públicos para el mapa y croquis de puestos: coordenadas,
 * calificación, promoción y productos activos. Pensado para polling
 * (auto-refresh en el cliente).
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  const market = await prisma.market.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      address: true,
      latitude: true,
      longitude: true,
      status: true,
    },
  });
  if (!market || market.status !== "ACTIVE") return fail("Mercado no encontrado", 404);

  const stalls = await prisma.stall.findMany({
    where: { marketId: id, status: "ACTIVE" },
    orderBy: { number: "asc" },
    include: {
      category: { select: { name: true } },
      location: { select: { name: true, latitude: true, longitude: true } },
      _count: { select: { products: { where: { status: "ACTIVE" } } } },
    },
  });

  const ratings = await prisma.stallReview.groupBy({
    by: ["stallId"],
    where: { stall: { marketId: id } },
    _avg: { rating: true },
    _count: { _all: true },
  });
  const ratingMap = new Map(ratings.map((r) => [r.stallId, r]));

  const data = stalls.map((s) => {
    // Coordenadas propias del puesto; si no, las de su ubicación/edificio.
    let lat: number | null = s.latitude != null ? Number(s.latitude) : null;
    let lng: number | null = s.longitude != null ? Number(s.longitude) : null;
    if (lat == null && s.location?.latitude != null && s.location?.longitude != null) {
      lat = Number(s.location.latitude);
      lng = Number(s.location.longitude);
    }
    const r = ratingMap.get(s.id);
    return {
      id: s.id,
      number: s.number,
      name: s.name,
      status: s.status,
      category: s.category?.name ?? null,
      zone: s.zone ?? s.location?.name ?? null,
      promotion: s.promotion,
      lat,
      lng,
      hasCoords: lat != null && lng != null,
      ratingAvg: r?._avg.rating != null ? Math.round(r._avg.rating * 10) / 10 : null,
      reviewCount: r?._count._all ?? 0,
      productCount: s._count.products,
    };
  });

  return ok({
    market: {
      id: market.id,
      name: market.name,
      address: market.address,
      lat: market.latitude != null ? Number(market.latitude) : null,
      lng: market.longitude != null ? Number(market.longitude) : null,
    },
    stalls: data,
    serverTime: new Date().toISOString(),
  });
}
