import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { ChevronRight, Search } from "lucide-react";
import MarketExplorer from "@/components/puestito/marketplace/MarketExplorer";
import type { StallMapItem } from "@/components/puestito/marketplace/StallsMapInner";

export const dynamic = "force-dynamic";

export default async function MapaMercadoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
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
      stalls: {
        where: { status: "ACTIVE" },
        orderBy: { number: "asc" },
        include: {
          category: { select: { name: true } },
          location: { select: { name: true, latitude: true, longitude: true } },
          _count: { select: { products: { where: { status: "ACTIVE" } } } },
        },
      },
    },
  });
  if (!market || market.status !== "ACTIVE") notFound();

  const ratings = await prisma.stallReview.groupBy({
    by: ["stallId"],
    where: { stall: { marketId: id } },
    _avg: { rating: true },
    _count: { _all: true },
  });
  const ratingMap = new Map(ratings.map((r) => [r.stallId, r]));

  const stalls: StallMapItem[] = market.stalls.map((s) => {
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
      category: s.category?.name ?? null,
      zone: s.zone ?? s.location?.name ?? null,
      promotion: s.promotion,
      status: s.status,
      lat,
      lng,
      ratingAvg: r?._avg.rating != null ? Math.round(r._avg.rating * 10) / 10 : null,
      reviewCount: r?._count._all ?? 0,
      productCount: s._count.products,
      stallHref: `/mercados/${market.id}/puestos/${s.id}`,
    };
  });

  return (
    <div className="max-w-6xl mx-auto px-4 py-6">
      <nav className="flex items-center gap-1.5 text-xs text-stone-400 mb-4">
        <Link href="/mercados" className="hover:text-[#168653]">Mercados</Link>
        <ChevronRight size={12} />
        <Link href={`/mercados/${market.id}`} className="hover:text-[#168653] truncate max-w-[200px]">
          {market.name}
        </Link>
        <ChevronRight size={12} />
        <span className="text-stone-600 font-medium">Mapa y croquis</span>
      </nav>

      <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
        <div>
          <h1 className="text-2xl font-bold text-[#17221C]">Mapa de puestos</h1>
          <p className="text-sm text-stone-500 mt-1">
            {market.name} · {market.stalls.length} puestos activos
            {market.address ? ` · ${market.address}` : ""}
          </p>
        </div>
        <Link
          href={`/mercados/buscar?market=${market.id}`}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#168653] px-4 py-2 text-sm font-bold text-white hover:bg-[#105C3B] transition"
        >
          <Search size={15} /> Buscar producto
        </Link>
      </div>

      <MarketExplorer
        marketId={market.id}
        marketName={market.name}
        marketAddress={market.address}
        marketLat={market.latitude != null ? Number(market.latitude) : null}
        marketLng={market.longitude != null ? Number(market.longitude) : null}
        initialStalls={stalls}
      />
    </div>
  );
}
