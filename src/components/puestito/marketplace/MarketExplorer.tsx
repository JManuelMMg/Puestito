"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { Map as MapIcon, LayoutGrid, RefreshCw, Navigation } from "lucide-react";
import type { StallMapItem } from "./StallsMapInner";
import RatingStars from "./RatingStars";

const StallsMap = dynamic(() => import("./StallsMap"), {
  ssr: false,
  loading: () => <div className="h-[420px] w-full animate-pulse bg-[#EFE3C9]" />,
});

interface Props {
  marketId: string;
  marketName: string;
  marketAddress?: string | null;
  marketLat?: number | null;
  marketLng?: number | null;
  initialStalls: StallMapItem[];
}

function naturalCompare(a: string, b: string) {
  return a.localeCompare(b, "es", { numeric: true, sensitivity: "base" });
}

function directionsUrl(s: StallMapItem, marketName: string, marketAddress?: string | null) {
  if (s.lat != null && s.lng != null) {
    return `https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}`;
  }
  const dest = `${marketName} puesto ${s.number}${marketAddress ? `, ${marketAddress}` : ""}`;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dest)}`;
}

export default function MarketExplorer({
  marketId,
  marketName,
  marketAddress,
  marketLat,
  marketLng,
  initialStalls,
}: Props) {
  const [stalls, setStalls] = useState(initialStalls);
  const [view, setView] = useState<"mapa" | "croquis">("mapa");
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  async function refresh() {
    setRefreshing(true);
    try {
      const res = await fetch(`/api/v1/markets/${marketId}/stalls-map`, { cache: "no-store" });
      const j = await res.json();
      if (j.ok) {
        setStalls(
          (j.data.stalls as (Omit<StallMapItem, "stallHref"> & { hasCoords?: boolean })[]).map((s) => ({
            ...s,
            stallHref: `/mercados/${marketId}/puestos/${s.id}`,
          })),
        );
        setUpdatedAt(new Date(j.data.serverTime ?? Date.now()));
      }
    } finally {
      setRefreshing(false);
    }
  }

  // Actualización en tiempo real (polling cada 30 s)
  useEffect(() => {
    const t = setInterval(refresh, 30000);
    return () => clearInterval(t);
  }, [marketId]);

  // Croquis: agrupa por zona/pasillo y ordena por número de puesto.
  const groups = useMemo(() => {
    const map = new Map<string, StallMapItem[]>();
    for (const s of stalls) {
      const key = s.zone?.trim() || " general";
      const arr = map.get(key) ?? [];
      arr.push(s);
      map.set(key, arr);
    }
    return [...map.entries()]
      .map(([zone, items]) => ({
        zone: zone.trim(),
        items: [...items].sort((a, b) => naturalCompare(a.number, b.number)),
      }))
      .sort((a, b) => naturalCompare(a.zone, b.zone));
  }, [stalls]);

  const locatedCount = stalls.filter((s) => s.lat != null && s.lng != null).length;

  return (
    <div>
      {/* Tabs + estado en vivo */}
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <div className="inline-flex rounded-full border border-[#E4D8C3] bg-white p-1">
          <button
            onClick={() => setView("mapa")}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-semibold transition ${
              view === "mapa" ? "bg-[#B75D29] text-white" : "text-[#6E675A] hover:text-[#302D24]"
            }`}
          >
            <MapIcon size={15} /> Mapa
          </button>
          <button
            onClick={() => setView("croquis")}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-semibold transition ${
              view === "croquis" ? "bg-[#B75D29] text-white" : "text-[#6E675A] hover:text-[#302D24]"
            }`}
          >
            <LayoutGrid size={15} /> Croquis
          </button>
        </div>
        <p className="text-xs text-stone-400 inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#B75D29] animate-pulse" />
          En vivo
          {updatedAt && ` · actualizado ${updatedAt.toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" })}`}
        </p>
        <button
          onClick={refresh}
          className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-[#B75D29] hover:underline"
        >
          <RefreshCw size={12} className={refreshing ? "animate-spin" : ""} /> Actualizar
        </button>
      </div>

      {view === "mapa" ? (
        <div className="rounded-3xl overflow-hidden border border-[#E4D8C3] bg-white shadow-sm">
          <div className="h-[420px] sm:h-[520px] relative">
            <StallsMap
              marketName={marketName}
              marketAddress={marketAddress}
              marketLat={marketLat}
              marketLng={marketLng}
              stalls={stalls}
            />
            <div className="absolute bottom-3 left-3 z-[500] rounded-full bg-white/95 px-3.5 py-1.5 text-[11px] font-semibold text-[#302D24] shadow-md border border-[#E4D8C3] pointer-events-none">
              {locatedCount} de {stalls.length} puestos ubicados · toca un pin para ver el puesto
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <p className="text-xs text-stone-400">
            Croquis generado automáticamente con la ubicación de cada puesto. Los casilleros
            marcados tienen posición exacta en el mapa.
          </p>
          {groups.map((g) => (
            <section key={g.zone}>
              <h3 className="text-sm font-bold text-[#302D24] mb-2 capitalize">
                {g.zone === "general" ? "Puestos" : g.zone}
                <span className="ml-2 text-xs font-normal text-stone-400">({g.items.length})</span>
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
                {g.items.map((s) => {
                  const located = s.lat != null && s.lng != null;
                  return (
                    <Link
                      key={s.id}
                      href={s.stallHref}
                      className={`group relative rounded-2xl border bg-white p-3 shadow-sm transition hover:shadow-md hover:border-[#B75D29]/40 ${
                        located ? "border-[#B75D29]/30" : "border-[#E4D8C3]"
                      }`}
                    >
                      {located && (
                        <span className="absolute top-2 right-2 text-[#B75D29]" title="Ubicado en el mapa">
                          <Navigation size={12} />
                        </span>
                      )}
                      <p className="font-bold text-[#302D24] text-sm">
                        #{s.number}
                        {s.promotion && (
                          <span className="ml-1.5 align-middle rounded-full bg-[#D99D48]/20 text-[#8a5a00] text-[10px] font-bold px-1.5 py-0.5">
                            Promo
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-stone-500 truncate mt-0.5">{s.name}</p>
                      <div className="mt-1.5 flex items-center justify-between gap-2">
                        <RatingStars value={s.ratingAvg ?? null} count={s.reviewCount} size={11} />
                        <a
                          href={directionsUrl(s, marketName, marketAddress)}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="text-[11px] font-semibold text-[#B75D29] hover:underline"
                        >
                          Cómo llegar
                        </a>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
