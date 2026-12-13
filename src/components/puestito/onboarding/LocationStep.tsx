"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { Crosshair, MapPin } from "lucide-react";
import { distanceMeters, MAX_STALL_DISTANCE_M, movePolygon, polygonCenter } from "@/lib/geo";
import StallShapeControls from "@/components/puestito/seller/StallShapeControls";
import type { LatLng, PlanSpace } from "@/components/puestito/seller/StallLocationMapInner";
import { readJson, networkFail } from "@/lib/fetch";

const StallLocationMapInner = dynamic(() => import("@/components/puestito/seller/StallLocationMapInner"), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse bg-[#EFE3C9]" />,
});

type Plan = { boundary: LatLng[] | null; spaces: (PlanSpace & { areaM2: number; width: number; length: number })[] };

export interface LocationStepProps {
  marketId: string;
  marketName: string;
  market: LatLng | null;
  stallNumber: string;
  value: LatLng | null;
  onChange: (p: LatLng | null) => void;
  /** Contorno que traza el propio vendedor (si su número no está ya en el plano). */
  shape: LatLng[] | null;
  onShapeChange: (shape: LatLng[] | null, pin: LatLng | null) => void;
}

/**
 * Paso del registro: el vendedor marca dónde está su puesto. Pide permiso de ubicación
 * (GPS) y, si el mercado ya tiene su plano dibujado, ubica solo el espacio de su número.
 */
export default function LocationStep({ marketId, marketName, market, stallNumber, value, onChange, shape, onShapeChange }: LocationStepProps) {
  const [draft, setDraft] = useState<LatLng[] | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [locating, setLocating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [recenterKey, setRecenterKey] = useState(0);
  const number = stallNumber.trim().toUpperCase();

  useEffect(() => {
    let alive = true;
    fetch(`/api/v1/markets/${marketId}/plan`)
      .then(readJson, networkFail)
      .then((j) => alive && j.ok && setPlan({ boundary: j.data.market.boundary, spaces: j.data.spaces }))
      .catch(() => {
        /* sin plano: se marca solo con el pin */
      });
    return () => {
      alive = false;
    };
  }, [marketId]);

  const ownSpace = useMemo(() => plan?.spaces.find((s) => s.number === number) ?? null, [plan, number]);

  // Si su número ya está dibujado en el plano, el pin arranca en su espacio.
  useEffect(() => {
    if (ownSpace && !value) {
      onChange(polygonCenter(ownSpace.polygon));
      // eslint-disable-next-line react-hooks/set-state-in-effect -- centrar una vez al encontrar su espacio
      setRecenterKey((k) => k + 1);
    }
  }, [ownSpace]);

  const distance = market && value ? distanceMeters(market, value) : null;
  const tooFar = distance != null && distance > MAX_STALL_DISTANCE_M;

  function useMyLocation() {
    if (!("geolocation" in navigator)) {
      setNotice("Tu teléfono no deja usar la ubicación aquí. Toca el mapa donde está tu puesto.");
      return;
    }
    setLocating(true);
    setNotice(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const p = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        if (market && distanceMeters(market, p) > MAX_STALL_DISTANCE_M) {
          setNotice(`Parece que no estás en ${marketName} ahora. Toca el mapa donde está tu puesto.`);
          setRecenterKey((k) => k + 1);
          return;
        }
        onChange(p);
        setRecenterKey((k) => k + 1);
        if (pos.coords.accuracy > 25) setNotice(`Tu GPS marca con ±${Math.round(pos.coords.accuracy)} m. Arrastra el pin para dejarlo justo en tu puesto.`);
      },
      (err) => {
        setLocating(false);
        setNotice(
          err.code === err.PERMISSION_DENIED
            ? "No diste permiso de ubicación. No pasa nada: toca el mapa donde está tu puesto."
            : "No pudimos leer tu ubicación. Toca el mapa donde está tu puesto.",
        );
      },
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 30_000 },
    );
  }

  return (
    <div className="flex flex-1 flex-col gap-3">
      <button
        type="button"
        onClick={useMyLocation}
        disabled={locating}
        className="puestito-focus inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#302D24] bg-white text-lg font-extrabold disabled:opacity-60"
      >
        <Crosshair size={22} aria-hidden /> {locating ? "Buscando tu ubicación…" : "Usar mi ubicación"}
      </button>

      <div className="relative h-[46dvh] min-h-72 overflow-hidden rounded-2xl border-2 border-[#E4D3B3]">
        <StallLocationMapInner
          stallNumber={number || "?"}
          market={market}
          marketName={marketName}
          neighbors={[]}
          value={value}
          onChange={(p) => {
            setNotice(null);
            // Con el trazo hecho, mover el pin lleva el puesto completo.
            if (shape && !ownSpace) onShapeChange(movePolygon(shape, p), p);
            else onChange(p);
          }}
          maxDistance={MAX_STALL_DISTANCE_M}
          recenterKey={recenterKey}
          boundary={plan?.boundary}
          spaces={plan?.spaces}
          shape={ownSpace ? null : shape}
          onShapeChange={(s) => onShapeChange(s, polygonCenter(s))}
          draft={draft}
          onDraftPoint={(q) => setDraft((d) => (d && d.length < 12 ? [...d, q] : d))}
        />
      </div>

      <p className="flex items-start gap-2 text-base text-[#3D392F]" aria-live="polite">
        <MapPin size={20} className="mt-0.5 shrink-0 text-[#B75D29]" aria-hidden />
        {tooFar
          ? `Ese punto queda a ${Math.round(distance!)} m de ${marketName}. Ponlo dentro del mercado.`
          : ownSpace
            ? `Tu puesto ${number} ya está en el plano del mercado: mide ${ownSpace.width} × ${ownSpace.length} m (${ownSpace.areaM2} m²).`
            : value
              ? "¡Listo! Puedes arrastrar el pin si quieres afinarlo."
              : "Toca el mapa donde está tu puesto, o usa tu ubicación si estás ahí."}
      </p>
      {!ownSpace && (
        <StallShapeControls
          large
          pin={value}
          shape={shape}
          onShape={(s) => onShapeChange(s, s && s.length >= 3 ? polygonCenter(s) : value)}
          draft={draft}
          onDraft={setDraft}
        />
      )}
      {notice && (
        <p role="status" className="rounded-2xl bg-[#FFF4E0] px-4 py-3 text-base font-semibold text-[#6B4A12]">
          {notice}
        </p>
      )}
    </div>
  );
}

/**
 * Lo que el paso guarda en el borrador del registro: "lat,lng", o vacío; si el vendedor
 * trazó su puesto, sigue "|lat,lng;lat,lng;…" con las esquinas.
 */
const pt = (p: LatLng) => `${p.lat.toFixed(7)},${p.lng.toFixed(7)}`;
export function encodePoint(p: LatLng | null, shape: LatLng[] | null = null): string {
  if (!p) return "";
  return shape && shape.length >= 3 ? `${pt(p)}|${shape.map(pt).join(";")}` : pt(p);
}
function parsePt(v: string): LatLng | null {
  const [lat, lng] = v.split(",").map(Number);
  return v && Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
}
export function decodePoint(v: string): LatLng | null {
  return parsePt(v.split("|")[0] ?? "");
}
export function decodeShape(v: string): LatLng[] | null {
  const part = v.split("|")[1];
  if (!part) return null;
  const pts = part.split(";").map(parsePt);
  return pts.length >= 3 && pts.every(Boolean) ? (pts as LatLng[]) : null;
}
