"use client";

import { useMemo, useState } from "react";
import { MapContainer, Marker, Popup, TileLayer } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { MarketMapProps } from "./MarketMap";
import MapTypeToggle, { type MapView } from "./MapTypeToggle";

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
  initialView = "map",
}: MarketMapProps) {
  const center = useMemo(() => [lat, lng] as [number, number], [lat, lng]);
  const [view, setView] = useState<MapView>(initialView);

  return (
    <div className="relative h-full w-full">
    <MapTypeToggle value={view} onChange={setView} />
    <MapContainer
      center={center}
      zoom={zoom}
      scrollWheelZoom
      className="h-full w-full"
    >
      {view === "satellite" ? (
        <>
          {/* Imágenes satelitales (Esri World Imagery) + etiquetas de calles */}
          <TileLayer
            key="sat"
            attribution="Imágenes &copy; Esri, Maxar, Earthstar Geographics"
            url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
            maxZoom={19}
          />
          <TileLayer
            key="sat-labels"
            url="https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}"
            maxZoom={19}
          />
        </>
      ) : (
      /* Tiles claros estilo Positron (CARTO + OpenStreetMap); la key es pública por diseño */
      <TileLayer
        key="map"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'
        url={`https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png${
          process.env.NEXT_PUBLIC_CARTO_API_KEY
            ? `?key=${process.env.NEXT_PUBLIC_CARTO_API_KEY}`
            : ""
        }`}
      />
      )}
      <Marker position={center} icon={pinIcon}>
        <Popup>
          <div className="min-w-[180px]">
            <p className="font-bold text-[#302D24] text-sm leading-tight">{title}</p>
            {subtitle && <p className="text-xs text-stone-500 mt-1">{subtitle}</p>}
            <div className="mt-2 flex gap-2 text-xs font-semibold">
              {directionsUrl ? (
                <a
                  href={directionsUrl}
                  className="text-[#B75D29] hover:underline"
                >
                  Cómo llegar →
                </a>
              ) : null}
            </div>
          </div>
        </Popup>
      </Marker>
    </MapContainer>
    </div>
  );
}
