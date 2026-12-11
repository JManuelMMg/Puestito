"use client";

import { useMemo } from "react";
import { MapContainer, Marker, Popup, TileLayer } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { MarketMapProps } from "./MarketMap";

// Marcador de marca Puestito: pin verde con detalle blanco.
const pinIcon = L.divIcon({
  className: "puestito-pin",
  html: `<div style="
    width:34px;height:34px;border-radius:50% 50% 50% 0;
    background:#B75D29;border:3px solid #fff;
    box-shadow:0 4px 12px rgba(23,60,45,.35);
    transform:rotate(-45deg);position:relative;
  "><div style="
    position:absolute;inset:8px;border-radius:50%;
    background:#D99D48;
  "></div></div>`,
  iconSize: [34, 34],
  iconAnchor: [17, 34],
  popupAnchor: [0, -30],
});

export default function MarketMapInner({
  lat,
  lng,
  title,
  subtitle,
  zoom = 17,
  directionsUrl,
}: MarketMapProps) {
  const center = useMemo(() => [lat, lng] as [number, number], [lat, lng]);
  const osmLink = `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=17/${lat}/${lng}`;

  return (
    <MapContainer
      center={center}
      zoom={zoom}
      scrollWheelZoom
      className="h-full w-full"
    >
      {/* Tiles claros estilo Positner (CARTO + OpenStreetMap); la key es pública por diseño */}
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'
        url={`https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png${
          process.env.NEXT_PUBLIC_CARTO_API_KEY
            ? `?key=${process.env.NEXT_PUBLIC_CARTO_API_KEY}`
            : ""
        }`}
      />
      <Marker position={center} icon={pinIcon}>
        <Popup>
          <div className="min-w-[180px]">
            <p className="font-bold text-[#302D24] text-sm leading-tight">{title}</p>
            {subtitle && <p className="text-xs text-stone-500 mt-1">{subtitle}</p>}
            <div className="mt-2 flex gap-2 text-xs font-semibold">
              {directionsUrl ? (
                <a
                  href={directionsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[#B75D29] hover:underline"
                >
                  Cómo llegar →
                </a>
              ) : null}
              <a href={osmLink} target="_blank" rel="noreferrer" className="text-stone-500 hover:underline">
                OpenStreetMap ↗
              </a>
            </div>
          </div>
        </Popup>
      </Marker>
    </MapContainer>
  );
}
