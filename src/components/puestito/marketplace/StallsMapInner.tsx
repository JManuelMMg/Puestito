"use client";

import { useEffect, useMemo } from "react";
import { MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { StallsMapProps } from "./StallsMap";

export interface StallMapItem {
  id: string;
  number: string;
  name: string;
  category?: string | null;
  zone?: string | null;
  promotion?: string | null;
  status?: string;
  lat: number | null;
  lng: number | null;
  ratingAvg?: number | null;
  reviewCount?: number;
  productCount?: number;
  stallHref: string;
}

// Pin verde de puesto: círculo con número.
function stallIcon(item: StallMapItem) {
  const hasPromo = !!item.promotion;
  const bg = item.status && item.status !== "ACTIVE" ? "#9CA3AF" : hasPromo ? "#B45309" : "#168653";
  return L.divIcon({
    className: "puestito-stall-pin",
    html: `<div style="
      min-width:30px;height:30px;padding:0 7px;border-radius:15px;
      background:${bg};border:2px solid #fff;
      box-shadow:0 3px 10px rgba(23,60,45,.35);
      display:flex;align-items:center;justify-content:center;
      color:#fff;font:700 12px/1 Inter,sans-serif;
    ">${item.number}</div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    popupAnchor: [0, -16],
  });
}

// Pin del mercado: cuadrado redondeado verde profundo.
const marketIcon = L.divIcon({
  className: "puestito-market-pin",
  html: `<div style="
    width:38px;height:38px;border-radius:12px;
    background:#105C3B;border:3px solid #fff;
    box-shadow:0 4px 14px rgba(16,92,59,.4);
    display:flex;align-items:center;justify-content:center;
    color:#F2B544;font:800 16px/1 Inter,sans-serif;
  ">P</div>`,
  iconSize: [38, 38],
  iconAnchor: [19, 19],
  popupAnchor: [0, -20],
});

function FitBounds({
  points,
}: {
  points: [number, number][];
}) {
  const map = useMap();
  useEffect(() => {
    if (points.length === 0) return;
    if (points.length === 1) {
      map.setView(points[0], 18);
    } else {
      map.fitBounds(L.latLngBounds(points), { padding: [36, 36], maxZoom: 19 });
    }
  }, [points.length]);
  return null;
}

export default function StallsMapInner({
  marketName,
  marketAddress,
  marketLat,
  marketLng,
  stalls,
}: StallsMapProps) {
  const located = useMemo(
    () =>
      stalls.filter(
        (s): s is StallMapItem & { lat: number; lng: number } =>
          s.lat != null && s.lng != null && Number.isFinite(s.lat) && Number.isFinite(s.lng),
      ),
    [stalls],
  );

  const points = useMemo<[number, number][]>(() => {
    const pts: [number, number][] = located.map((s) => [s.lat, s.lng]);
    if (marketLat != null && marketLng != null) pts.push([marketLat, marketLng]);
    return pts;
  }, [located, marketLat, marketLng]);

  const fallbackCenter = useMemo<[number, number]>(() => {
    if (points.length > 0) return points[0];
    return [19.4326, -99.1332]; // CDMX centro como fallback visual
  }, [points]);

  return (
    <MapContainer
      center={fallbackCenter}
      zoom={17}
      scrollWheelZoom
      className="h-full w-full"
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'
        url={`https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png${
          process.env.NEXT_PUBLIC_CARTO_API_KEY
            ? `?key=${process.env.NEXT_PUBLIC_CARTO_API_KEY}`
            : ""
        }`}
      />
      <FitBounds points={points} />

      {marketLat != null && marketLng != null && (
        <Marker position={[marketLat, marketLng]} icon={marketIcon}>
          <Popup>
            <div className="min-w-[170px]">
              <p className="font-bold text-[#17221C] text-sm leading-tight">{marketName}</p>
              {marketAddress && <p className="text-xs text-stone-500 mt-1">{marketAddress}</p>}
            </div>
          </Popup>
        </Marker>
      )}

      {located.map((s) => (
        <Marker key={s.id} position={[s.lat, s.lng]} icon={stallIcon(s)}>
          <Popup>
            <div className="min-w-[200px]">
              <p className="font-bold text-[#17221C] text-sm leading-tight">
                Puesto {s.number} — {s.name}
              </p>
              <p className="text-xs text-stone-500 mt-0.5">
                {s.category ?? "Varios"}
                {s.zone ? ` · ${s.zone}` : ""}
                {s.productCount != null ? ` · ${s.productCount} producto${s.productCount === 1 ? "" : "s"}` : ""}
              </p>
              {s.ratingAvg != null && (
                <p className="text-xs mt-1">
                  <span className="text-[#F2B544]">★</span>{" "}
                  <span className="font-semibold text-[#17221C]">{s.ratingAvg.toFixed(1)}</span>
                  <span className="text-stone-400"> ({s.reviewCount})</span>
                </p>
              )}
              {s.promotion && (
                <p className="mt-1.5 rounded-lg bg-[#F2B544]/20 px-2 py-1 text-[11px] font-semibold text-[#8a5a00]">
                  {s.promotion}
                </p>
              )}
              <div className="mt-2 flex flex-col gap-1 text-xs font-semibold">
                <a href={s.stallHref} className="text-[#168653] hover:underline">
                  Ver puesto y catálogo →
                </a>
                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-stone-500 hover:underline"
                >
                  Cómo llegar (Google Maps) ↗
                </a>
              </div>
            </div>
          </Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}
