import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok } from "@/lib/api";

export const dynamic = "force-dynamic";

const UNIT_LABEL: Record<string, string> = {
  PIECE: "Pieza",
  KILOGRAM: "Kilogramo",
  GRAM: "Gramo",
  LITER: "Litro",
  PACKAGE: "Paquete",
  BOX: "Caja",
  DOZEN: "Docena",
};

/**
 * GET /api/v1/products/search?q=jitomate&marketId=...
 * Búsqueda pública de productos entre puestos: devuelve precio,
 * promoción, tipo/unidad, calificación y ubicación para dirigirse.
 */
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q")?.trim() ?? "";
  const marketId = req.nextUrl.searchParams.get("marketId")?.trim() || undefined;
  if (q.length < 2) return ok({ products: [], query: q });

  const products = await prisma.product.findMany({
    where: {
      status: "ACTIVE",
      OR: [
        { name: { contains: q, mode: "insensitive" } },
        { description: { contains: q, mode: "insensitive" } },
        { category: { name: { contains: q, mode: "insensitive" } } },
      ],
      stall: {
        status: "ACTIVE",
        market: {
          status: "ACTIVE",
          ...(marketId ? { id: marketId } : {}),
        },
      },
    },
    include: {
      category: { select: { name: true } },
      inventory: { select: { quantity: true, reserved: true } },
      stall: {
        select: {
          id: true,
          number: true,
          name: true,
          promotion: true,
          zone: true,
          latitude: true,
          longitude: true,
          category: { select: { name: true } },
          location: { select: { name: true, latitude: true, longitude: true } },
          market: {
            select: {
              id: true,
              name: true,
              address: true,
              latitude: true,
              longitude: true,
            },
          },
        },
      },
    },
    orderBy: [{ promoPrice: "asc" }, { price: "asc" }, { name: "asc" }],
    take: 60,
  });

  const stallIds = [...new Set(products.map((p) => p.stallId))];
  const ratings = stallIds.length
    ? await prisma.stallReview.groupBy({
        by: ["stallId"],
        where: { stallId: { in: stallIds } },
        _avg: { rating: true },
        _count: { _all: true },
      })
    : [];
  const ratingMap = new Map(ratings.map((r) => [r.stallId, r]));

  const data = products.map((p) => {
    const s = p.stall;
    let lat: number | null = s.latitude != null ? Number(s.latitude) : null;
    let lng: number | null = s.longitude != null ? Number(s.longitude) : null;
    if (lat == null && s.location?.latitude != null && s.location?.longitude != null) {
      lat = Number(s.location.latitude);
      lng = Number(s.location.longitude);
    }
    if (lat == null && s.market.latitude != null && s.market.longitude != null) {
      lat = Number(s.market.latitude);
      lng = Number(s.market.longitude);
    }
    const r = ratingMap.get(p.stallId);
    const promo =
      p.promoPrice != null && Number(p.promoPrice) < Number(p.price)
        ? Number(p.promoPrice)
        : null;
    return {
      id: p.id,
      name: p.name,
      description: p.description,
      imageUrl: p.imageUrl,
      price: Number(p.price),
      promoPrice: promo,
      unit: p.unit,
      unitLabel: UNIT_LABEL[p.unit] ?? p.unit.toLowerCase(),
      category: p.category?.name ?? null,
      available:
        p.trackStock && p.inventory
          ? Math.max(0, Number(p.inventory.quantity.minus(p.inventory.reserved)))
          : null,
      stall: {
        id: s.id,
        number: s.number,
        name: s.name,
        promotion: s.promotion,
        zone: s.zone ?? s.location?.name ?? null,
        category: s.category?.name ?? null,
        ratingAvg: r?._avg.rating != null ? Math.round(r._avg.rating * 10) / 10 : null,
        reviewCount: r?._count._all ?? 0,
      },
      market: {
        id: s.market.id,
        name: s.market.name,
        address: s.market.address,
      },
      coords: lat != null && lng != null ? { lat, lng } : null,
    };
  });

  return ok({ products: data, query: q });
}
