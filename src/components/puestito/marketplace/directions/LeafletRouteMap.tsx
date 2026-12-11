"use client";

import { useEffect } from "react";
import { CircleMarker, MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { LatLng } from "./route-engine";
import type { RouteMapProps } from "./GoogleRouteMap";

const destIcon = L.divIcon({
  className: "puestito-pin",
  html: `<div style="width:34px;height:34px;border-radius:50% 50% 50% 0;background:#168653;border:3px solid #fff;box-shadow:0 4px 12px rgba(23,60,45,.35);transform:rotate(-45deg);position:relative;"><div style="position:absolute;inset:8px;border-radius:50%;background:#F2B544;"></div></div>`,
  iconSize: [34, 34],
  iconAnchor: [17, 34],
});

function FitRoute({ points }: { points: LatLng[] }) {
  const map = useMap();
  useEffect(() => {
    if (points.length === 0) return;
    if (points.length === 1) {
      map.setView([points[0].lat, points[0].lng], 16);
      return;
    }
    map.fitBounds(L.latLngBounds(points.map((p) => [p.lat, p.lng])), { padding: [40, 40] });
  }, [map, points]);
  return null;
}

export default function LeafletRouteMap({ origin, destination, destinationName, path }: RouteMapProps) {
  const center = destination ?? origin ?? { lat: 19.4326, lng: -99.1332 };
  const fitPoints = path.length ? path : [origin, destination].filter((p): p is LatLng => p != null);
  return (
    <MapContainer center={[center.lat, center.lng]} zoom={15} scrollWheelZoom className="h-full w-full">
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'
        url={`https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png${
          process.env.NEXT_PUBLIC_CARTO_API_KEY ? `?key=${process.env.NEXT_PUBLIC_CARTO_API_KEY}` : ""
        }`}
      />
      <FitRoute points={fitPoints} />
      {path.length > 0 && (
        <>
          <Polyline positions={path.map((p) => [p.lat, p.lng])} pathOptions={{ color: "#fff", weight: 9 }} />
          <Polyline positions={path.map((p) => [p.lat, p.lng])} pathOptions={{ color: "#168653", weight: 5 }} />
        </>
      )}
      {origin && (
        <CircleMarker
          center={[origin.lat, origin.lng]}
          radius={8}
          pathOptions={{ color: "#fff", weight: 3, fillColor: "#2563eb", fillOpacity: 1 }}
        >
          <Tooltip>Tu ubicación</Tooltip>
        </CircleMarker>
      )}
      {destination && (
        <Marker position={[destination.lat, destination.lng]} icon={destIcon}>
          <Tooltip>{destinationName}</Tooltip>
        </Marker>
      )}
    </MapContainer>
  );
}
