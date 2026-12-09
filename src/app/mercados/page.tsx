import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { MapPin, Clock, Store, ArrowRight } from "lucide-react";
import { fmtMXN } from "@/components/puestito/ui";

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

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      {/* Hero */}
      <section className="rounded-3xl bg-gradient-to-br from-[#159B67] to-[#116149] text-white p-8 sm:p-12 mb-10 relative overflow-hidden">
        <div className="relative z-10 max-w-xl">
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
            Compra en tu mercado, como siempre.
          </h1>
          <p className="mt-3 text-white/85 leading-relaxed">
            Explora puestos, descubre productos frescos y haz tu pedido para recoger
            directamente en el mercado. Sin apps dedelivery, sin complicaciones.
          </p>
          <div className="mt-5 flex flex-wrap gap-2 text-xs font-medium">
            {["Productos frescos", "Pago en el puesto o CoDi", "Recoge en el mercado"].map((t) => (
              <span key={t} className="rounded-full bg-white/15 px-3 py-1.5">{t}</span>
            ))}
          </div>
        </div>
        <Store size={180} className="absolute -right-6 -bottom-8 text-white/10 rotate-12" />
      </section>

      {query && (
        <p className="text-sm text-stone-500 mb-4">
          {markets.length} resultado{markets.length === 1 ? "" : "s"} para “{query}”
        </p>
      )}

      {markets.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#e7ded0] bg-white p-12 text-center">
          <Store size={40} className="mx-auto text-stone-300 mb-3" />
          <p className="font-semibold text-[#202923]">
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
                className="group bg-white rounded-2xl border border-[#e7ded0] overflow-hidden shadow-sm hover:shadow-md hover:border-[#159B67]/40 transition flex flex-col"
              >
                <div className="h-36 bg-gradient-to-br from-[#159B67]/15 via-[#F5BD45]/20 to-[#FFF9ED] relative">
                  {m.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={m.imageUrl} alt={m.name} className="h-full w-full object-cover" />
                  ) : (
                    <div className="absolute inset-0 grid place-items-center">
                      <Store size={48} className="text-[#159B67]/30" />
                    </div>
                  )}
                  <span className="absolute top-3 left-3 rounded-full bg-white/90 px-2.5 py-1 text-xs font-semibold text-[#116149]">
                    {m._count.stalls} puestos
                  </span>
                </div>
                <div className="p-4 flex flex-col flex-1">
                  <h2 className="font-bold text-[#202923] group-hover:text-[#159B67] transition">{m.name}</h2>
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
                    <div className="mt-3 pt-3 border-t border-[#f0e9dc] flex flex-wrap gap-1.5">
                      {topProducts.map((p) => (
                        <span key={p.id} className="rounded-full bg-[#FFF9ED] border border-[#e7ded0] px-2 py-0.5 text-[11px] text-stone-600">
                          {p.name} · {fmtMXN(Number(p.price))}
                        </span>
                      ))}
                    </div>
                  )}
                  <span className="mt-auto pt-3 inline-flex items-center gap-1 text-sm font-semibold text-[#159B67]">
                    Ver mercado <ArrowRight size={15} className="group-hover:translate-x-0.5 transition-transform" />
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
