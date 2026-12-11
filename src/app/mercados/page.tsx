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

  // Colores pastel rotativos para los mosaicos de categorías
  const PASTELS = [
    "bg-[#F3E9D7] text-[#302D24]",
    "bg-[#FDF3DC] text-[#8a5a00]",
    "bg-[#F3E9D7] text-[#B75D29]",
    "bg-[#FCE8EC] text-[#b4233c]",
    "bg-[#FDF3DC] text-[#8A6410]",
    "bg-[#E9ECD9] text-[#96A24C]",
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      {/* Banner promocional */}
      <section className="relative overflow-hidden rounded-[28px] bg-[#302D24] text-white mb-10">
        <div className="absolute -right-16 -top-16 h-64 w-64 rounded-full bg-[#B75D29]/60" />
        <div className="absolute right-24 -bottom-20 h-56 w-56 rounded-full bg-[#D99D48]/25" />
        <div className="absolute right-64 top-10 h-24 w-24 rounded-full bg-white/10" />
        <div className="relative z-10 px-7 py-10 sm:px-12 sm:py-14 max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-widest text-[#D99D48] mb-3">
            Mercado en tu bolsillo
          </p>
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.05]">
            El poder de tu mercado, en la palma de tu mano.
          </h1>
          <p className="mt-4 text-white/80 text-sm sm:text-base leading-relaxed max-w-md">
            Compara precios entre puestos, ubica tu producto en el mapa y recoge
            directamente en el mercado. Sin intermediarios.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link
              href="/mercados/buscar"
              className="inline-flex items-center gap-2 rounded-full bg-[#D99D48] px-6 py-3 text-sm font-extrabold text-[#302D24] hover:brightness-95 transition"
            >
              <Search size={17} /> Buscar productos
            </Link>
            <a
              href="#mercados"
              className="inline-flex items-center gap-2 rounded-full border border-white/30 px-6 py-3 text-sm font-bold text-white hover:bg-white/10 transition"
            >
              Explorar mercados
            </a>
          </div>
        </div>
      </section>

      {/* Categorías en mosaico */}
      {categoryNames.length > 0 && (
        <section className="mb-10">
          <h2 className="text-lg font-bold text-[#302D24] mb-4">Explora por categoría</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {categoryNames.slice(0, 12).map((c, i) => (
              <Link
                key={c.name}
                href={`/mercados/buscar?q=${encodeURIComponent(c.name)}`}
                className={`rounded-2xl px-4 py-5 text-center text-sm font-bold transition hover:-translate-y-0.5 hover:shadow-md ${PASTELS[i % PASTELS.length]}`}
              >
                {c.name}
              </Link>
            ))}
          </div>
        </section>
      )}

      {query && (
        <p className="text-sm text-stone-500 mb-4">
          {markets.length} resultado{markets.length === 1 ? "" : "s"} para “{query}”
        </p>
      )}

      {markets.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#E4D8C3] bg-white p-12 text-center">
          <Store size={40} className="mx-auto text-stone-300 mb-3" />
          <p className="font-semibold text-[#302D24]">
            {query ? "Sin resultados para tu búsqueda" : "Aún no hay mercados publicados"}
          </p>
          <p className="text-sm text-stone-400 mt-1">
            {query ? "Prueba con otro nombre, puesto o producto." : "Vuelve pronto o sé el primero en registrar tu mercado."}
          </p>
        </div>
      ) : (
        <>
          <h2 id="mercados" className="text-lg font-bold text-[#302D24] mb-4 scroll-mt-24">
            Mercados populares
            <span className="ml-2 text-sm font-normal text-stone-400">({markets.length})</span>
          </h2>
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {markets.map((m) => {
            const hours = todayHours(m.hours);
            const topProducts = m.stalls.flatMap((s) => s.products).slice(0, 3);
            return (
              <Link
                key={m.id}
                href={`/mercados/${m.id}`}
                className="group bg-white rounded-3xl border border-[#E4D8C3] overflow-hidden shadow-sm hover:shadow-lg hover:-translate-y-1 hover:border-[#B75D29]/30 transition-all duration-200 flex flex-col"
              >
                <div className="h-44 bg-[#F3E9D7] relative">
                  {m.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={m.imageUrl} alt={m.name} className="h-full w-full object-cover" />
                  ) : (
                    <div className="absolute inset-0 grid place-items-center">
                      <Store size={48} className="text-[#B75D29]/30" />
                    </div>
                  )}
                  <span className="absolute top-3 left-3 rounded-full bg-white/90 px-2.5 py-1 text-xs font-semibold text-[#302D24]">
                    {m._count.stalls} puestos
                  </span>
                </div>
                <div className="p-4 flex flex-col flex-1">
                  <h2 className="font-bold text-[#302D24] group-hover:text-[#B75D29] transition">{m.name}</h2>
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
                    <div className="mt-3 pt-3 border-t border-[#EFE3C9] flex flex-wrap gap-1.5">
                      {topProducts.map((p) => (
                        <span key={p.id} className="rounded-full bg-[#F7F0E4] border border-[#E4D8C3] px-2 py-0.5 text-[11px] text-stone-600">
                          {p.name} · {fmtMXN(Number(p.price))}
                        </span>
                      ))}
                    </div>
                  )}
                  <span className="mt-auto pt-3 inline-flex w-fit items-center gap-1.5 rounded-full bg-[#B75D29] px-4 py-2 text-sm font-bold text-white group-hover:bg-[#302D24] transition">
                    Ver mercado <ArrowRight size={15} />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
        </>
      )}
    </div>
  );
}
