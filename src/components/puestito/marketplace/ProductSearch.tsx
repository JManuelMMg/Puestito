"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Search, Package, Navigation, Store, ArrowRight } from "lucide-react";
import { fmtMXN } from "@/components/puestito/ui";
import RatingStars from "./RatingStars";

interface SearchResult {
  id: string;
  name: string;
  description: string | null;
  imageUrl: string | null;
  price: number;
  promoPrice: number | null;
  unit: string;
  unitLabel: string;
  category: string | null;
  available: number | null;
  stall: {
    id: string;
    number: string;
    name: string;
    promotion: string | null;
    zone: string | null;
    category: string | null;
    ratingAvg: number | null;
    reviewCount: number;
  };
  market: { id: string; name: string; address: string | null };
  coords: { lat: number; lng: number } | null;
}

function directionsUrl(p: SearchResult) {
  if (p.coords) {
    return `https://www.google.com/maps/dir/?api=1&destination=${p.coords.lat},${p.coords.lng}`;
  }
  const dest = `${p.market.name} puesto ${p.stall.number}${p.market.address ? `, ${p.market.address}` : ""}`;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dest)}`;
}

export default function ProductSearch({
  marketId,
  initialQuery = "",
}: {
  marketId?: string;
  initialQuery?: string;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  async function run(q: string) {
    const term = q.trim();
    if (term.length < 2) {
      setResults([]);
      setSearched(false);
      return;
    }
    setLoading(true);
    try {
      const params = new URLSearchParams({ q: term });
      if (marketId) params.set("marketId", marketId);
      const res = await fetch(`/api/v1/products/search?${params}`, { cache: "no-store" });
      const j = await res.json();
      if (j.ok) setResults(j.data.products);
      setSearched(true);
    } finally {
      setLoading(false);
    }
  }

  function onChange(v: string) {
    setQuery(v);
    if (debounce.current) clearTimeout(debounce.current);
    debounce.current = setTimeout(() => run(v), 400);
  }

  useEffect(() => {
    if (initialQuery.trim().length < 2) return;
    const t = setTimeout(() => run(initialQuery), 0);
    return () => clearTimeout(t);
  }, []);

  return (
    <div>
      <div className="relative max-w-xl">
        <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-stone-400" />
        <input
          value={query}
          onChange={(e) => onChange(e.target.value)}
          placeholder="¿Qué buscas? Ej. jitomate, tortilla, agua…"
          className="w-full rounded-full border border-[#E4E9E6] bg-white pl-11 pr-4 py-3 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-[#168653]/30 focus:border-[#168653]"
          aria-label="Buscar producto"
        />
      </div>

      <div className="mt-5 space-y-3">
        {loading && <p className="text-sm text-stone-400">Buscando…</p>}

        {!loading && searched && results.length === 0 && (
          <div className="rounded-2xl border border-dashed border-[#E4E9E6] bg-white p-10 text-center">
            <Package size={32} className="mx-auto text-stone-300 mb-2" />
            <p className="text-sm text-stone-500">
              No encontramos &ldquo;{query}&rdquo; en los puestos activos.
            </p>
            <p className="text-xs text-stone-400 mt-1">Prueba con otro nombre o revisa el croquis del mercado.</p>
          </div>
        )}

        {!loading && results.map((p) => {
          const out = p.available != null && p.available <= 0;
          return (
            <div
              key={p.id}
              className="bg-white rounded-2xl border border-[#E4E9E6] p-4 shadow-sm flex gap-4"
            >
              <div className="h-20 w-20 shrink-0 rounded-2xl bg-[#E8F5EE] overflow-hidden grid place-items-center">
                {p.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.imageUrl} alt={p.name} className="h-full w-full object-cover" />
                ) : (
                  <Package size={28} className="text-[#168653]/40" />
                )}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-bold text-[#17221C] text-sm truncate">{p.name}</p>
                    <p className="text-xs text-stone-400 mt-0.5">
                      por {p.unitLabel}
                      {p.category ? ` · ${p.category}` : ""}
                      {out ? " · Agotado" : ""}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    {p.promoPrice != null ? (
                      <>
                        <p className="text-xs text-stone-400 line-through">{fmtMXN(p.price)}</p>
                        <p className="font-bold text-[#168653]">{fmtMXN(p.promoPrice)}</p>
                      </>
                    ) : (
                      <p className="font-bold text-[#168653]">{fmtMXN(p.price)}</p>
                    )}
                  </div>
                </div>

                {/* Puesto + ubicación */}
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                  <Link
                    href={`/mercados/${p.market.id}/puestos/${p.stall.id}`}
                    className="font-semibold text-[#17221C] hover:text-[#168653] inline-flex items-center gap-1"
                  >
                    <Store size={12} className="text-[#168653]" />
                    Puesto {p.stall.number} — {p.stall.name}
                    <ArrowRight size={11} />
                  </Link>
                  <span className="text-stone-400">{p.market.name}</span>
                  {p.stall.zone && <span className="text-stone-400">· {p.stall.zone}</span>}
                  <RatingStars value={p.stall.ratingAvg} count={p.stall.reviewCount} size={11} />
                </div>

                {p.stall.promotion && (
                  <p className="mt-1.5 inline-block rounded-lg bg-[#F2B544]/15 px-2 py-1 text-[11px] font-semibold text-[#8a5a00]">
                    {p.stall.promotion}
                  </p>
                )}

                <div className="mt-2.5 flex gap-2">
                  <Link
                    href={`/mercados/${p.market.id}/puestos/${p.stall.id}`}
                    className="inline-flex items-center gap-1 rounded-full bg-[#168653] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#105C3B] transition"
                  >
                    Ver puesto
                  </Link>
                  <a
                    href={directionsUrl(p)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-full border border-[#E4E9E6] px-3.5 py-1.5 text-xs font-bold text-[#17221C] hover:border-[#168653]/40 hover:text-[#168653] transition"
                  >
                    <Navigation size={12} /> Cómo llegar
                  </a>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
