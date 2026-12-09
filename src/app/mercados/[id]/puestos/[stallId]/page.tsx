import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { ChevronRight, MapPin, Navigation, TicketPercent } from "lucide-react";
import StallCatalog, { type CatalogProduct } from "@/components/puestito/marketplace/StallCatalog";
import MarketMap from "@/components/puestito/marketplace/MarketMap";
import RatingStars from "@/components/puestito/marketplace/RatingStars";
import StallReviews from "@/components/puestito/marketplace/StallReviews";

export const dynamic = "force-dynamic";

export default async function StallPage({
  params,
}: {
  params: Promise<{ id: string; stallId: string }>;
}) {
  const { id, stallId } = await params;

  const stall = await prisma.stall.findFirst({
    where: { id: stallId, marketId: id, status: "ACTIVE" },
    include: {
      market: { select: { id: true, name: true, address: true, status: true } },
      merchant: { include: { user: { select: { name: true } } } },
      category: { select: { id: true, name: true } },
      location: true,
      products: {
        where: { status: "ACTIVE" },
        orderBy: [{ categoryId: "asc" }, { name: "asc" }],
        include: {
          category: { select: { id: true, name: true } },
          inventory: { select: { quantity: true, reserved: true } },
        },
      },
    },
  });
  if (!stall || stall.market.status !== "ACTIVE") notFound();

  const [ratingAgg, recentReviews] = await Promise.all([
    prisma.stallReview.aggregate({
      where: { stallId: stall.id },
      _avg: { rating: true },
      _count: { _all: true },
    }),
    prisma.stallReview.findMany({
      where: { stallId: stall.id },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
  ]);
  const ratingAvg =
    ratingAgg._avg.rating != null ? Math.round(ratingAgg._avg.rating * 10) / 10 : null;

  // Coordenadas del puesto: propias > ubicación > mercado.
  let mapLat: number | null = stall.latitude != null ? Number(stall.latitude) : null;
  let mapLng: number | null = stall.longitude != null ? Number(stall.longitude) : null;
  if (mapLat == null && stall.location?.latitude != null && stall.location?.longitude != null) {
    mapLat = Number(stall.location.latitude);
    mapLng = Number(stall.location.longitude);
  }

  const categories = [
    ...new Map(
      stall.products
        .filter((p) => p.category)
        .map((p) => [p.category!.id, { id: p.category!.id, name: p.category!.name }]),
    ).values(),
  ];

  const products: CatalogProduct[] = stall.products.map((p) => ({
    id: p.id,
    name: p.name,
    description: p.description,
    imageUrl: p.imageUrl,
    price: Number(p.price),
    promoPrice: p.promoPrice != null && Number(p.promoPrice) < Number(p.price) ? Number(p.promoPrice) : null,
    unit: p.unit,
    categoryId: p.categoryId,
    available:
      p.trackStock && p.inventory
        ? Math.max(0, Number(p.inventory.quantity.minus(p.inventory.reserved)))
        : null,
  }));

  return (
    <div className="max-w-6xl mx-auto px-4 py-6">
      {/* Breadcrumb */}
      <nav className="flex items-center gap-1.5 text-xs text-stone-400 mb-4">
        <Link href="/mercados" className="hover:text-[#168653]">Mercados</Link>
        <ChevronRight size={12} />
        <Link href={`/mercados/${stall.market.id}`} className="hover:text-[#168653] truncate max-w-[200px]">
          {stall.market.name}
        </Link>
        <ChevronRight size={12} />
        <span className="text-stone-600 font-medium">Puesto {stall.number}</span>
      </nav>

      {/* Header del puesto */}
      <div className="bg-white rounded-2xl border border-[#E4E9E6] p-5 mb-6 flex items-center gap-4">
        <span className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-[#168653] text-white font-bold text-2xl">
          {stall.number}
        </span>
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-[#17221C] truncate">{stall.name}</h1>
          <p className="text-sm text-stone-500 truncate">
            {stall.category?.name ?? "Varios"} · {stall.merchant?.user?.name ?? "Comerciante"}
          </p>
          {stall.market.address && (
            <p className="text-xs text-stone-400 flex items-center gap-1 mt-1">
              <MapPin size={12} /> {stall.market.address}
            </p>
          )}
          <div className="mt-1.5">
            <RatingStars value={ratingAvg} count={ratingAgg._count._all} size={14} />
          </div>
        </div>
        {mapLat != null && mapLng != null && (
          <a
            href={`https://www.google.com/maps/dir/?api=1&destination=${mapLat},${mapLng}`}
            target="_blank"
            rel="noreferrer"
            className="ml-auto hidden sm:inline-flex items-center gap-1 rounded-full border border-[#E4E9E6] px-3 py-1.5 text-xs font-bold text-[#17221C] hover:border-[#168653]/40 hover:text-[#168653] transition"
          >
            <Navigation size={13} /> Cómo llegar
          </a>
        )}
        <span className="hidden sm:inline-flex rounded-full bg-emerald-100 text-emerald-700 text-xs font-bold px-3 py-1">
          Recoge en el puesto
        </span>
      </div>

      {stall.promotion && (
        <div className="mb-6 flex items-center gap-3 rounded-2xl border border-[#F2B544]/50 bg-[#F2B544]/10 px-4 py-3">
          <TicketPercent size={20} className="text-[#8a5a00] shrink-0" />
          <p className="text-sm font-semibold text-[#8a5a00]">{stall.promotion}</p>
        </div>
      )}

      <StallCatalog
        marketId={stall.market.id}
        marketName={stall.market.name}
        stallId={stall.id}
        stallName={stall.name}
        stallNumber={stall.number}
        categories={categories}
        products={products}
      />

      <div className="mt-8">
        <StallReviews
          stallId={stall.id}
          initialAvg={ratingAvg}
          initialCount={ratingAgg._count._all}
          initialReviews={recentReviews.map((r) => ({
            id: r.id,
            rating: r.rating,
            comment: r.comment,
            authorName: r.authorName,
            createdAt: r.createdAt.toISOString(),
          }))}
        />
      </div>

      {/* Mapa del puesto (Leaflet + OpenStreetMap) */}
      {mapLat != null && mapLng != null && (
        <div className="mt-10">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg font-bold text-[#17221C]">
              ¿Dónde queda el puesto {stall.number}?
              {stall.location?.name ? ` — ${stall.location.name}` : ""}
            </h2>
            <Link
              href={`/mercados/${stall.market.id}/mapa`}
              className="text-xs font-semibold text-[#168653] hover:underline"
            >
              Ver croquis del mercado →
            </Link>
          </div>
          {(() => {
            const lat = mapLat;
            const lng = mapLng;
            return (
              <div className="rounded-3xl overflow-hidden border border-[#E4E9E6] bg-white shadow-sm">
                <div className="h-[320px] sm:h-[400px]">
                  <MarketMap
                    lat={lat}
                    lng={lng}
                    title={`Puesto ${stall.number} — ${stall.name}`}
                    subtitle={stall.market.address ?? undefined}
                    zoom={18}
                    directionsUrl={`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`}
                  />
                </div>
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
}
