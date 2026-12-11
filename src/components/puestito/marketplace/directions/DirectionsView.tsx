"use client";

import { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { Footprints, Car, Bus, LocateFixed, RefreshCw, MapPin } from "lucide-react";
import {
  computeRoute,
  formatDistance,
  formatDuration,
  type LatLng,
  type RouteResult,
  type TravelMode,
} from "./route-engine";

const loadingBox = () => <div className="h-full w-full animate-pulse bg-[#EDF1EE]" />;
const GoogleRouteMap = dynamic(() => import("./GoogleRouteMap"), { ssr: false, loading: loadingBox });
const LeafletRouteMap = dynamic(() => import("./LeafletRouteMap"), { ssr: false, loading: loadingBox });

const MODES: { id: TravelMode; label: string; Icon: typeof Car }[] = [
  { id: "WALK", label: "A pie", Icon: Footprints },
  { id: "DRIVE", label: "Auto", Icon: Car },
  { id: "TRANSIT", label: "Transporte", Icon: Bus },
];

export interface DirectionsViewProps {
  destName: string;
  destCoords?: LatLng | null;
  destAddress?: string | null;
}

type GeoState = "idle" | "locating" | "ok" | "denied" | "unavailable";

export default function DirectionsView({ destName, destCoords, destAddress }: DirectionsViewProps) {
  const hasGoogle = Boolean(process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY);
  const [mode, setMode] = useState<TravelMode>("WALK");
  const [origin, setOrigin] = useState<LatLng | null>(null);
  const [geo, setGeo] = useState<GeoState>("locating");
  const [route, setRoute] = useState<RouteResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Solo actualiza estado desde los callbacks de la API de geolocalización.
  const requestPosition = useCallback(() => {
    if (!("geolocation" in navigator)) {
      queueMicrotask(() => setGeo("unavailable"));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setOrigin({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setGeo("ok");
      },
      (err) => setGeo(err.code === err.PERMISSION_DENIED ? "denied" : "unavailable"),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 },
    );
  }, []);

  const locate = useCallback(() => {
    setGeo("locating");
    requestPosition();
  }, [requestPosition]);

  useEffect(() => {
    requestPosition();
  }, [requestPosition]);

  useEffect(() => {
    if (!origin || (!destCoords && !destAddress)) return;
    const ctrl = new AbortController();
    queueMicrotask(() => {
      if (ctrl.signal.aborted) return;
      setLoading(true);
      setError(null);
    });
    computeRoute(origin, { coords: destCoords ?? undefined, address: destAddress ?? undefined }, mode, ctrl.signal)
      .then(setRoute)
      .catch((e: Error) => {
        if (e.name === "AbortError") return;
        setRoute(null);
        setError(e.message || "No pudimos calcular la ruta.");
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false);
      });
    return () => ctrl.abort();
  }, [origin, mode, destCoords, destAddress]);

  const mapProps = {
    origin,
    destination: route?.destination ?? destCoords ?? null,
    destinationName: destName,
    path: route?.path ?? [],
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
      <div className="rounded-3xl overflow-hidden border border-[#E4E9E6] bg-white shadow-sm h-[55vh] min-h-[320px] lg:h-[640px]">
        {hasGoogle ? <GoogleRouteMap {...mapProps} /> : <LeafletRouteMap {...mapProps} />}
      </div>

      <aside className="rounded-3xl border border-[#E4E9E6] bg-white shadow-sm p-4 flex flex-col gap-4 lg:max-h-[640px]">
        <div className="flex items-start gap-2">
          <MapPin size={18} className="mt-0.5 text-[#168653] shrink-0" />
          <div className="min-w-0">
            <p className="text-xs text-stone-400">Destino</p>
            <p className="font-bold text-[#17221C] leading-tight">{destName}</p>
            {destAddress && <p className="text-xs text-stone-500 mt-0.5">{destAddress}</p>}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-1 rounded-2xl bg-[#F1F4F2] p-1" role="radiogroup" aria-label="Modo de traslado">
          {MODES.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={mode === id}
              onClick={() => setMode(id)}
              className={`flex flex-col items-center gap-0.5 rounded-xl py-2 text-xs font-semibold transition ${
                mode === id ? "bg-white text-[#168653] shadow-sm" : "text-[#68756D] hover:text-[#17221C]"
              }`}
            >
              <Icon size={18} />
              {label}
            </button>
          ))}
        </div>

        {geo === "locating" && (
          <div className="text-sm text-stone-500">
            Obteniendo tu ubicación… Acepta el permiso del navegador.
            <button
              type="button"
              onClick={locate}
              className="ml-1 inline-flex items-center gap-1 font-semibold text-[#168653] hover:underline"
            >
              <LocateFixed size={13} /> Usar mi ubicación
            </button>
          </div>
        )}
        {(geo === "denied" || geo === "unavailable") && (
          <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3 text-sm text-amber-900">
            {geo === "denied"
              ? "Permite el acceso a tu ubicación para trazar la ruta desde donde estás."
              : "No pudimos obtener tu ubicación."}
            <button
              type="button"
              onClick={locate}
              className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#168653] px-3 py-1.5 text-xs font-bold text-white"
            >
              <LocateFixed size={14} /> Intentar de nuevo
            </button>
          </div>
        )}

        {error && <p className="rounded-2xl bg-red-50 border border-red-200 p-3 text-sm text-red-800">{error}</p>}

        {route && (
          <div className="flex items-end justify-between">
            <div>
              <p className="text-2xl font-extrabold text-[#17221C]">{formatDuration(route.durationSec)}</p>
              <p className="text-sm text-stone-500">{formatDistance(route.distanceMeters)}</p>
            </div>
            <button
              type="button"
              onClick={locate}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E4E9E6] px-3 py-1.5 text-xs font-bold text-[#17221C] hover:text-[#168653] disabled:opacity-50"
            >
              <RefreshCw size={13} className={loading ? "animate-spin" : ""} /> Recalcular
            </button>
          </div>
        )}
        {loading && !route && <p className="text-sm text-stone-500">Calculando ruta…</p>}

        {route && route.steps.length > 0 && (
          <ol className="flex-1 overflow-y-auto divide-y divide-[#EEF2EF] -mx-1 px-1">
            {route.steps.map((s, i) => (
              <li key={i} className="flex gap-3 py-2.5 text-sm">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#EDF5F0] text-[11px] font-bold text-[#168653]">
                  {i + 1}
                </span>
                <div className="min-w-0">
                  <p className="text-[#17221C]">{s.text}</p>
                  {s.distanceMeters > 0 && (
                    <p className="text-xs text-stone-400">{formatDistance(s.distanceMeters)}</p>
                  )}
                </div>
              </li>
            ))}
          </ol>
        )}

        {route && (
          <p className="text-[11px] text-stone-400">
            Ruta calculada con {route.provider === "google" ? "Google Maps" : "OpenStreetMap"}.
          </p>
        )}
      </aside>
    </div>
  );
}
