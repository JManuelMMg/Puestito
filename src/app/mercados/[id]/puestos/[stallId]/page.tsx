import Link from "next/link";
import { inAppDirectionsHref } from "@/lib/directions";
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
      market: {
        select: { id: true, name: true, address: true, status: true, latitude: true, longitude: true },
      },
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
  // Sin coordenadas propias: se muestra el mercado como ubicación aproximada.
  const approxLocation = mapLat == null || mapLng == null;
  if (approxLocation && stall.market.latitude != null && stall.market.longitude != null) {
    mapLat = Number(stall.market.latitude);
    mapLng = Number(stall.market.longitude);
  }
  const stallLabel = `Puesto ${stall.number} — ${stall.name}`;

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
        <Link href="/mercados" className="hover:text-[#B75D29]">Mercados</Link>
        <ChevronRight size={12} />
        <Link href={`/mercados/${stall.market.id}`} className="hover:text-[#B75D29] truncate max-w-[200px]">
          {stall.market.name}
        </Link>
        <ChevronRight size={12} />
        <span className="text-stone-600 font-medium">Puesto {stall.number}</span>
      </nav>

      {/* Header del puesto — banda de categoría + card */}
      <div className="bg-white rounded-3xl border border-[#E4D8C3] overflow-hidden shadow-sm mb-6">
        <div className="h-28 bg-[#F3E9D7] relative flex items-end p-5">
          <span className="grid h-16 w-16 place-items-center rounded-2xl bg-white/80 backdrop-blur text-[#302D24] font-extrabold text-3xl shadow-sm">
            {stall.number}
          </span>
          {stall.category?.name && (
            <span className="absolute top-4 right-4 rounded-full bg-white/80 px-3 py-1 text-xs font-bold text-[#302D24]">
              {stall.category.name}
            </span>
          )}
        </div>
        <div className="p-5 flex flex-wrap items-center gap-4">
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-extrabold text-[#302D24] truncate">{stall.name}</h1>
            <p className="text-sm text-stone-500 truncate">
              {stall.merchant?.user?.name ?? "Comerciante"}
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1">
              <RatingStars value={ratingAvg} count={ratingAgg._count._all} size={14} />
              {stall.market.address && (
                <span className="text-xs text-stone-400 inline-flex items-center gap-1">
                  <MapPin size={12} /> {stall.market.address}
                </span>
              )}
            </div>
          </div>
          {mapLat != null && mapLng != null && (
            <a
              href={inAppDirectionsHref({ lat: mapLat, lng: mapLng, name: stallLabel })}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E4D8C3] px-4 py-2.5 text-sm font-bold text-[#302D24] hover:border-[#B75D29]/40 hover:text-[#B75D29] transition"
            >
              <Navigation size={14} /> Cómo llegar
            </a>
          )}
          <span className="inline-flex rounded-full bg-emerald-100 text-emerald-700 text-xs font-bold px-3.5 py-2">
            Recoge en el puesto
          </span>
        </div>

        {/* Ubicación del puesto: mapa con vista de calles o satélite */}
        {mapLat != null && mapLng != null && (
          <div className="border-t border-[#E4D8C3]">
            <div className="h-[280px] sm:h-[360px]">
              <MarketMap
                lat={mapLat}
                lng={mapLng}
                title={stallLabel}
                subtitle={stall.location?.name ?? stall.market.address ?? undefined}
                zoom={approxLocation ? 17 : 19}
                directionsUrl={inAppDirectionsHref({ lat: mapLat, lng: mapLng, name: stallLabel })}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-xs">
              <span className="inline-flex items-center gap-1 text-stone-500">
                <MapPin size={12} />
                {approxLocation
                  ? `Ubicación aproximada: ${stall.market.name}`
                  : `Puesto ${stall.number}${stall.location?.name ? ` · ${stall.location.name}` : ""} en ${stall.market.name}`}
              </span>
              <Link
                href={`/mercados/${stall.market.id}/mapa`}
                className="font-semibold text-[#B75D29] hover:underline"
              >
                Ver croquis del mercado →
              </Link>
            </div>
          </div>
        )}
      </div>

      {stall.promotion && (
        <div className="mb-6 flex items-center gap-3 rounded-2xl border border-[#D99D48]/50 bg-[#D99D48]/10 px-4 py-3">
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

    </div>
  );
}
