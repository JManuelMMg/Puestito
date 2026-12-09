import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { MapPin, Clock, Store, ArrowRight, Search } from "lucide-react";
import { fmtMXN } from "@/lib/format";
import RatingStars from "@/components/puestito/marketplace/RatingStars";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Mercados populares",
  description: "Descubre mercados, puestos y productos cerca de ti. Pide y recoge en el mercado.",
};

const DAY_NAMES = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];

function todayHours(hours: unknown): string | null {
  if (!hours || typeof hours !== "object") return null;
  const day = DAY_NAMES[new Date().getDay()];
  const entry = (hours as Record<string, { open?: string; close?: string }>)[day];
  if (!entry?.open || !entry?.close) return null;
  return `${entry.open} – ${entry.close}`;
}

export default async function MercadosPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  const query = q?.trim();

  const markets = await prisma.market.findMany({
    where: {
      status: "ACTIVE",
      ...(query
        ? {
            OR: [
              { name: { contains: query, mode: "insensitive" } },
              { description: { contains: query, mode: "insensitive" } },
              { address: { contains: query, mode: "insensitive" } },
              {
                stalls: {
                  some: {
                    status: "ACTIVE",
                    OR: [
                      { name: { contains: query, mode: "insensitive" } },
                      { number: { contains: query } },
                      { products: { some: { name: { contains: query, mode: "insensitive" } } } },
                    ],
                  },
                },
              },
            ],
          }
        : {}),
    },
    include: {
      organization: { select: { name: true } },
      _count: { select: { stalls: { where: { status: "ACTIVE" } } } },
      stalls: {
        where: { status: "ACTIVE" },
        take: 4,
        orderBy: { number: "asc" },
        include: {
          merchant: { include: { user: { select: { name: true } } } },
          products: {
            where: { status: "ACTIVE" },
            take: 4,
            orderBy: { createdAt: "desc" },
          },
        },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 24,
  });

  // Categorías comerciales disponibles (chips estilo storefront)
  const categoryNames = await prisma.marketCategory.findMany({
    select: { name: true },
    distinct: ["name"],
    take: 10,
    orderBy: { name: "asc" },
  });

  // Calificación promedio por mercado (promedio de sus puestos)
  const marketIds = markets.map((m) => m.id);
  const allStalls = marketIds.length
    ? await prisma.stall.findMany({
        where: { marketId: { in: marketIds } },
        select: { id: true, marketId: true },
      })
    : [];
  const stallToMarket = new Map(allStalls.map((s) => [s.id, s.marketId]));
  const marketRating = new Map<string, { sum: number; count: number }>();
  if (allStalls.length) {
    const revs = await prisma.stallReview.findMany({
      where: { stallId: { in: allStalls.map((s) => s.id) } },
      select: { stallId: true, rating: true },
    });
    for (const r of revs) {
      const mid = stallToMarket.get(r.stallId);
      if (!mid) continue;
      const cur = marketRating.get(mid) ?? { sum: 0, count: 0 };
      cur.sum += r.rating;
      cur.count += 1;
      marketRating.set(mid, cur);
    }
  }
  const ratingOf = (mid: string) => {
    const r = marketRating.get(mid);
    return r && r.count > 0 ? { avg: Math.round((r.sum / r.count) * 10) / 10, count: r.count } : { avg: null, count: 0 };
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      {/* Hero estilo storefront */}
      <section className="mb-8">
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#17221C]">
          ¿Qué se te antoja hoy?
        </h1>
        <p className="mt-2 text-[#68756D]">
          Compra directo en los mercados populares: compara precios, ubica tu puesto y recoge en el mercado.
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Link
            href="/mercados/buscar"
            className="inline-flex items-center gap-2 rounded-full bg-[#168653] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#105C3B] transition"
          >
            <Search size={16} /> Buscar productos
          </Link>
          {categoryNames.slice(0, 8).map((c) => (
            <Link
              key={c.name}
              href={`/mercados/buscar?q=${encodeURIComponent(c.name)}`}
              className="rounded-full border border-[#E4E9E6] bg-white px-3.5 py-2 text-xs font-semibold text-[#68756D] hover:border-[#168653]/50 hover:text-[#168653] transition"
            >
              {c.name}
            </Link>
          ))}
        </div>
      </section>

      {query && (
        <p className="text-sm text-stone-500 mb-4">
          {markets.length} resultado{markets.length === 1 ? "" : "s"} para “{query}”
        </p>
      )}

      {markets.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#E4E9E6] bg-white p-12 text-center">
          <Store size={40} className="mx-auto text-stone-300 mb-3" />
          <p className="font-semibold text-[#17221C]">
            {query ? "Sin resultados para tu búsqueda" : "Aún no hay mercados publicados"}
          </p>
          <p className="text-sm text-stone-400 mt-1">
            {query ? "Prueba con otro nombre, puesto o producto." : "Vuelve pronto o sé el primero en registrar tu mercado."}
          </p>
        </div>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {markets.map((m) => {
            const hours = todayHours(m.hours);
            const topProducts = m.stalls.flatMap((s) => s.products).slice(0, 3);
            return (
              <Link
                key={m.id}
                href={`/mercados/${m.id}`}
                className="group bg-white rounded-2xl border border-[#E4E9E6] overflow-hidden shadow-sm hover:shadow-md hover:border-[#168653]/40 transition-[box-shadow,border-color] duration-200 flex flex-col"
              >
                <div className="h-36 bg-[#E8F5EE] relative">
                  {m.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={m.imageUrl} alt={m.name} className="h-full w-full object-cover" />
                  ) : (
                    <div className="absolute inset-0 grid place-items-center">
                      <Store size={48} className="text-[#168653]/30" />
                    </div>
                  )}
                  <span className="absolute top-3 left-3 rounded-full bg-white/90 px-2.5 py-1 text-xs font-semibold text-[#105C3B]">
                    {m._count.stalls} puestos
                  </span>
                </div>
                <div className="p-4 flex flex-col flex-1">
                  <h2 className="font-bold text-[#17221C] group-hover:text-[#168653] transition">{m.name}</h2>
                  {(() => {
                    const r = ratingOf(m.id);
                    return r.avg != null ? (
                      <span className="mt-1 inline-block"><RatingStars value={r.avg} count={r.count} size={13} /></span>
                    ) : null;
                  })()}
                  {m.description && (
                    <p className="text-xs text-stone-500 mt-1 line-clamp-2">{m.description}</p>
                  )}
                  <div className="mt-2 space-y-1 text-xs text-stone-500">
                    {m.address && (
                      <p className="flex items-center gap-1.5 truncate">
                        <MapPin size={13} className="shrink-0" /> {m.address}
                      </p>
                    )}
                    {hours && (
                      <p className="flex items-center gap-1.5">
                        <Clock size={13} className="shrink-0" /> Hoy {hours}
                      </p>
                    )}
                  </div>
                  {topProducts.length > 0 && (
                    <div className="mt-3 pt-3 border-t border-[#EDF1EE] flex flex-wrap gap-1.5">
                      {topProducts.map((p) => (
                        <span key={p.id} className="rounded-full bg-[#F7F9F7] border border-[#E4E9E6] px-2 py-0.5 text-[11px] text-stone-600">
                          {p.name} · {fmtMXN(Number(p.price))}
                        </span>
                      ))}
                    </div>
                  )}
                  <span className="mt-auto pt-3 inline-flex w-fit items-center gap-1.5 rounded-full bg-[#168653] px-4 py-2 text-sm font-bold text-white group-hover:bg-[#105C3B] transition">
                    Ver mercado <ArrowRight size={15} />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
