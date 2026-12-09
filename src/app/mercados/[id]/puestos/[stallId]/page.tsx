import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { ChevronRight, MapPin } from "lucide-react";
import StallCatalog, { type CatalogProduct } from "@/components/puestito/marketplace/StallCatalog";
import MarketMap from "@/components/puestito/marketplace/MarketMap";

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
        <Link href="/mercados" className="hover:text-[#159B67]">Mercados</Link>
        <ChevronRight size={12} />
        <Link href={`/mercados/${stall.market.id}`} className="hover:text-[#159B67] truncate max-w-[200px]">
          {stall.market.name}
        </Link>
        <ChevronRight size={12} />
        <span className="text-stone-600 font-medium">Puesto {stall.number}</span>
      </nav>

      {/* Header del puesto */}
      <div className="bg-white rounded-2xl border border-[#e7ded0] p-5 mb-6 flex items-center gap-4">
        <span className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-[#159B67] text-white font-extrabold text-2xl">
          {stall.number}
        </span>
        <div className="min-w-0">
          <h1 className="text-xl font-extrabold text-[#202923] truncate">{stall.name}</h1>
          <p className="text-sm text-stone-500 truncate">
            {stall.category?.name ?? "Varios"} · {stall.merchant?.user?.name ?? "Comerciante"}
          </p>
          {stall.market.address && (
            <p className="text-xs text-stone-400 flex items-center gap-1 mt-1">
              <MapPin size={12} /> {stall.market.address}
            </p>
          )}
        </div>
        <span className="ml-auto hidden sm:inline-flex rounded-full bg-emerald-100 text-emerald-700 text-xs font-bold px-3 py-1">
          Recoge en el puesto
        </span>
      </div>

      <StallCatalog
        marketId={stall.market.id}
        marketName={stall.market.name}
        stallId={stall.id}
        stallName={stall.name}
        stallNumber={stall.number}
        categories={categories}
        products={products}
      />

      {/* Mapa del puesto (Leaflet + OpenStreetMap) */}
      {stall.location?.latitude != null && stall.location?.longitude != null && (
        <div className="mt-10">
          <h2 className="text-lg font-bold text-[#202923] mb-3">
            ¿Dónde queda el puesto {stall.number}?
            {stall.location.name ? ` — ${stall.location.name}` : ""}
          </h2>
          {(() => {
            const lat = Number(stall.location!.latitude);
            const lng = Number(stall.location!.longitude);
            return (
              <div className="rounded-3xl overflow-hidden border border-[#e7ded0] bg-white shadow-sm">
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
