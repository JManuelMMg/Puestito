import Link from "next/link";
import { inAppDirectionsHref } from "@/lib/directions";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { MapPin, Clock, Store, ArrowRight, ShieldCheck, Megaphone, Navigation, Search, Map as MapIcon } from "lucide-react";
import { fmtMXN } from "@/lib/format";
import MarketMap from "@/components/puestito/marketplace/MarketMap";
import RatingStars from "@/components/puestito/marketplace/RatingStars";

export const dynamic = "force-dynamic";

const DAY_NAMES = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const DAY_FULL = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

// Pasteles rotativos para las bandas de categoría de cada puesto
const PASTELS = [
  "bg-[#E8F5EE] text-[#105C3B]",
  "bg-[#FDF3DC] text-[#8a5a00]",
  "bg-[#EAF1FB] text-[#1d4ed8]",
  "bg-[#FCE8EC] text-[#b4233c]",
  "bg-[#EFE9FB] text-[#5b3fb8]",
  "bg-[#E5F4F1] text-[#0f6b5c]",
];

function hoursToday(hours: unknown): string | null {
  if (!hours || typeof hours !== "object") return null;
  const day = DAY_NAMES[new Date().getDay()];
  const entry = (hours as Record<string, { open?: string; close?: string }>)[day];
  return entry?.open && entry?.close ? `${entry.open} – ${entry.close}` : null;
}

function hoursWeek(hours: unknown): { day: string; range: string }[] {
  if (!hours || typeof hours !== "object") return [];
  const h = hours as Record<string, { open?: string; close?: string }>;
  return DAY_NAMES.map((d, i) => ({
    day: DAY_FULL[i],
    range: h[d]?.open && h[d]?.close ? `${h[d].open} – ${h[d].close}` : "Cerrado",
  }));
}

/** Coordenadas del mercado: las guardadas o geocodificadas con Nominatim (OSM). */
async function resolveCoords(market: {
  latitude: unknown; longitude: unknown; address: string | null; name: string;
}): Promise<{ lat: number; lng: number } | null> {
  const lat = Number(market.latitude);
  const lng = Number(market.longitude);
  if (market.latitude != null && market.longitude != null && !Number.isNaN(lat) && !Number.isNaN(lng)) {
    return { lat, lng };
  }
  const q = market.address ?? market.name;
  if (!q) return null;
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`,
      { headers: { "User-Agent": "Puestito/1.0 (https://puestito-psi.vercel.app)" }, next: { revalidate: 86400 } },
    );
    const json = (await res.json()) as { lat: string; lon: string }[];
    if (json[0]) return { lat: Number(json[0].lat), lng: Number(json[0].lon) };
  } catch { /* sin geocodificación disponible */ }
  return null;
}

export default async function MercadoDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const market = await prisma.market.findUnique({
    where: { id },
    include: {
      organization: { select: { name: true } },
      locations: true,
      categories: { orderBy: { name: "asc" } },
      announcements: { orderBy: { createdAt: "desc" }, take: 5 },
      stalls: {
        where: { status: "ACTIVE" },
        orderBy: { number: "asc" },
        include: {
          merchant: { include: { user: { select: { name: true } } } },
          category: { select: { name: true } },
          products: {
            where: { status: "ACTIVE" },
            take: 3,
            orderBy: { createdAt: "desc" },
          },
          _count: { select: { products: { where: { status: "ACTIVE" } } } },
        },
      },
    },
  });
  if (!market || market.status !== "ACTIVE") notFound();

  // Calificaciones promedio por puesto
  const ratingAgg = await prisma.stallReview.groupBy({
    by: ["stallId"],
    where: { stall: { marketId: id } },
    _avg: { rating: true },
    _count: { _all: true },
  });
  const ratingMap = new Map(ratingAgg.map((r) => [r.stallId, r]));
  const ratingOf = (stallId: string) => {
    const r = ratingMap.get(stallId);
    return {
      avg: r?._avg.rating != null ? Math.round(r._avg.rating * 10) / 10 : null,
      count: r?._count._all ?? 0,
    };
  };

  const today = hoursToday(market.hours);
  const week = hoursWeek(market.hours);
  const coords = await resolveCoords(market);
  const directionsUrl = coords
    ? inAppDirectionsHref({ lat: coords.lat, lng: coords.lng, name: market.name })
    : market.address
      ? inAppDirectionsHref({ address: market.address, name: market.name })
      : null;

  // Calificación general del mercado (promedio ponderado de sus puestos)
  let ratingSum = 0;
  let ratingCount = 0;
  for (const s of market.stalls) {
    const r = ratingMap.get(s.id);
    if (r && r._avg.rating != null) {
      ratingSum += r._avg.rating * r._count._all;
      ratingCount += r._count._all;
    }
  }
  const marketRating = ratingCount > 0 ? Math.round((ratingSum / ratingCount) * 10) / 10 : null;

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      {/* Header del mercado — estilo tienda */}
      <div className="rounded-3xl overflow-hidden border border-[#E4E9E6] bg-white shadow-sm mb-8">
        <div className="h-40 sm:h-48 bg-[#E8F5EE] relative">
          {market.imageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={market.imageUrl} alt={market.name} className="h-full w-full object-cover" />
          )}
          {!market.imageUrl && (
            <div className="absolute inset-0 grid place-items-center">
              <Store size={64} className="text-[#168653]/20" />
            </div>
          )}
        </div>
        <div className="p-5 sm:p-6">
          <div className="flex flex-wrap items-start gap-4">
            <div className="h-16 w-16 sm:h-20 sm:w-20 shrink-0 rounded-2xl bg-[#168653] grid place-items-center text-white font-extrabold text-2xl shadow-sm">
              {market.name.charAt(0).toUpperCase()}
            </div>
            <div className="flex-1 min-w-52">
              <p className="text-xs font-medium text-stone-400">{market.organization.name}</p>
              <h1 className="text-2xl sm:text-3xl font-bold text-[#17221C]">{market.name}</h1>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-stone-500">
                <RatingStars value={marketRating} count={ratingCount} size={15} />
                <span className="inline-flex items-center gap-1">
                  <MapPin size={13} className="text-[#168653]" /> {market.address ?? "Por confirmar"}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock size={13} className="text-[#168653]" /> Hoy {today ?? "—"}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Store size={13} className="text-[#168653]" /> {market.stalls.length} puestos
                </span>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                href={`/mercados/buscar?market=${market.id}`}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#168653] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#105C3B] transition"
              >
                <Search size={15} /> Buscar productos
              </Link>
              <Link
                href={`/mercados/${market.id}/mapa`}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E4E9E6] px-4 py-2.5 text-sm font-bold text-[#17221C] hover:border-[#168653]/40 hover:text-[#168653] transition"
              >
                <MapIcon size={15} /> Mapa y croquis
              </Link>
              {directionsUrl && (
                <a
                  href={directionsUrl}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#E4E9E6] px-4 py-2.5 text-sm font-bold text-[#17221C] hover:border-[#168653]/40 hover:text-[#168653] transition"
                >
                  <Navigation size={15} /> Cómo llegar
                </a>
              )}
            </div>
          </div>
          {market.description && (
            <p className="mt-4 text-sm text-stone-600">{market.description}</p>
          )}
        </div>
      </div>

      {/* Horarios */}
      {week.length > 0 && (
        <details className="mb-8 rounded-2xl border border-[#E4E9E6] bg-white p-4 group">
          <summary className="cursor-pointer text-sm font-semibold text-[#17221C] flex items-center gap-2">
            <Clock size={16} className="text-[#168653]" /> Horarios de atención
          </summary>
          <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            {week.map((d) => (
              <div key={d.day} className="rounded-lg bg-[#F7F9F7] px-3 py-2">
                <p className="font-semibold text-[#17221C]">{d.day}</p>
                <p className="text-stone-500">{d.range}</p>
              </div>
            ))}
          </div>
        </details>
      )}

      {/* Avisos del mercado */}
      {market.announcements.length > 0 && (
        <div className="space-y-2 mb-8">
          {market.announcements.map((a) => (
            <div key={a.id} className="flex items-start gap-3 rounded-2xl border border-[#F2B544]/50 bg-[#F7F9F7] px-4 py-3">
              <Megaphone size={18} className="text-[#F2B544] shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-bold text-[#17221C]">{a.title}</p>
                <p className="text-sm text-stone-600">{a.body}</p>
                <p className="text-[11px] text-stone-400 mt-1">
                  {new Date(a.createdAt).toLocaleDateString("es-MX", { timeZone: "America/Mexico_City" })}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Categorías comerciales */}
      {market.categories.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-6">
          {market.categories.map((c) => (
            <span key={c.id} className="rounded-full border border-[#E4E9E6] bg-white px-3 py-1 text-xs font-medium text-stone-600">
              {c.name}
            </span>
          ))}
        </div>
      )}

      {/* Puestos */}
      <h2 className="text-lg font-bold text-[#17221C] mb-4">
        Puestos en {market.name}
        <span className="ml-2 text-sm font-normal text-stone-400">({market.stalls.length})</span>
      </h2>

      {market.stalls.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#E4E9E6] bg-white p-12 text-center text-stone-400">
          Este mercado aún no tiene puestos publicados.
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {market.stalls.map((s, idx) => {
            const pastel = PASTELS[(market.categories.findIndex((c) => c.id === s.categoryId) + idx) % PASTELS.length];
            const [pastelBg, pastelText] = pastel.split(" ");
            return (
            <Link
              key={s.id}
              href={`/mercados/${market.id}/puestos/${s.id}`}
              className="group bg-white rounded-3xl border border-[#E4E9E6] overflow-hidden shadow-sm hover:shadow-lg hover:-translate-y-1 hover:border-[#168653]/30 transition-all duration-200 flex flex-col"
            >
              {/* Banda de categoría — zona "imagen" de la card */}
              <div className={`h-28 ${pastelBg} relative flex items-end p-4`}>
                <span className={`grid h-14 w-14 place-items-center rounded-2xl bg-white/80 backdrop-blur ${pastelText} font-extrabold text-2xl shadow-sm`}>
                  {s.number}
                </span>
                <span className="absolute top-3 right-3 rounded-full bg-white/80 px-2.5 py-1 text-[11px] font-bold text-[#17221C]">
                  {s.category?.name ?? "Varios"}
                </span>
                {s.promotion && (
                  <span className="absolute bottom-3 left-3 rounded-full bg-[#F2B544] text-[#17221C] text-[10px] font-extrabold px-2.5 py-1 shadow-sm">
                    {s.promotion}
                  </span>
                )}
              </div>
              <div className="p-4 flex flex-col flex-1">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-bold text-[#17221C] truncate group-hover:text-[#168653] transition">{s.name}</p>
                    <p className="text-xs text-stone-400 truncate">
                      {s.merchant?.user?.name ?? "Comerciante"}
                    </p>
                    {(() => {
                      const r = ratingOf(s.id);
                      return r.avg != null ? (
                        <span className="mt-0.5 inline-block"><RatingStars value={r.avg} count={r.count} size={11} /></span>
                      ) : null;
                    })()}
                  </div>
                </div>
              {s.products.length > 0 ? (
                <div className="mt-3 space-y-1">
                  {s.products.map((p) => (
                    <p key={p.id} className="text-xs text-stone-600 flex justify-between gap-2">
                      <span className="truncate">{p.name}</span>
                      <span className="font-semibold shrink-0">
                        {p.promoPrice != null && Number(p.promoPrice) < Number(p.price) ? (
                          <>
                            <span className="text-stone-400 line-through mr-1">{fmtMXN(Number(p.price))}</span>
                            <span className="text-[#168653]">{fmtMXN(Number(p.promoPrice))}</span>
                          </>
                        ) : (
                          fmtMXN(Number(p.price))
                        )}
                      </span>
                    </p>
                  ))}
                </div>
              ) : (
                <p className="mt-3 text-xs text-stone-400">Catálogo en preparación</p>
              )}
              <div className="mt-3 flex items-center justify-between gap-2">
                <span className="text-xs text-stone-400">
                  {s._count.products} producto{s._count.products === 1 ? "" : "s"}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#168653] px-3.5 py-1.5 text-xs font-bold text-white group-hover:bg-[#105C3B] transition">
                  Ver puesto <ArrowRight size={12} />
                </span>
              </div>
              </div>
            </Link>
            );
          })}
        </div>
      )}

      {/* Mapa interactivo (Leaflet + OpenStreetMap) */}
      {coords && (
        <div className="mt-10">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg font-bold text-[#17221C]">Ubicación en el mapa</h2>
            <div className="flex items-center gap-3">
              <Link
                href={`/mercados/${market.id}/mapa`}
                className="text-xs font-semibold text-[#168653] hover:underline"
              >
                Ver mapa de puestos →
              </Link>
              <a
                href={directionsUrl ?? "#"}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#168653] hover:underline"
              >
                <Navigation size={12} /> Cómo llegar
              </a>
            </div>
          </div>
          <div className="rounded-3xl overflow-hidden border border-[#E4E9E6] bg-white shadow-sm">
            <div className="h-[380px] sm:h-[440px] relative">
              <MarketMap
                lat={coords.lat}
                lng={coords.lng}
                title={market.name}
                subtitle={market.address ?? undefined}
                directionsUrl={directionsUrl}
              />
              <div className="absolute bottom-3 left-3 z-[500] rounded-full bg-white/95 backdrop-blur px-3.5 py-1.5 text-[11px] font-semibold text-[#17221C] shadow-md border border-[#E4E9E6] pointer-events-none">
                <MapPin size={11} className="inline -mt-0.5 mr-1 text-[#168653]" />
                {market.name}
              </div>
            </div>
          </div>
        </div>
      )}

      <p className="mt-10 flex items-center gap-2 text-xs text-stone-400">
        <ShieldCheck size={14} className="text-[#168653]" />
        Los pedidos se recogen directamente en el puesto. El pago se realiza en el mercado
        (efectivo o CoDi) — Puestito nunca retiene tu dinero.
      </p>
    </div>
  );
}
