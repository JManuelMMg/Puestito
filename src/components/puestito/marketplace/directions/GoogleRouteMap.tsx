/// <reference types="google.maps" />
"use client";

import { useEffect } from "react";
import { APIProvider, Map, Marker, useMap } from "@vis.gl/react-google-maps";
import type { LatLng } from "./route-engine";

export interface RouteMapProps {
  origin: LatLng | null;
  destination: LatLng | null;
  destinationName: string;
  path: LatLng[];
}

function RouteLayer({ origin, destination, path }: Omit<RouteMapProps, "destinationName">) {
  const map = useMap();

  // Línea de la ruta
  useEffect(() => {
    if (!map || path.length === 0) return;
    const halo = new google.maps.Polyline({
      path,
      map,
      strokeColor: "#ffffff",
      strokeOpacity: 1,
      strokeWeight: 9,
      zIndex: 1,
    });
    const line = new google.maps.Polyline({
      path,
      map,
      strokeColor: "#168653",
      strokeOpacity: 1,
      strokeWeight: 5,
      zIndex: 2,
    });
    return () => {
      halo.setMap(null);
      line.setMap(null);
    };
  }, [map, path]);

  // Encuadre: ruta completa, o los puntos disponibles
  useEffect(() => {
    if (!map) return;
    const pts = path.length ? path : [origin, destination].filter((p): p is LatLng => p != null);
    if (pts.length === 0) return;
    if (pts.length === 1) {
      map.setCenter(pts[0]);
      map.setZoom(16);
      return;
    }
    const bounds = new google.maps.LatLngBounds();
    pts.forEach((p) => bounds.extend(p));
    map.fitBounds(bounds, 48);
  }, [map, path, origin, destination]);

  return null;
}

export default function GoogleRouteMap(props: RouteMapProps) {
  const center = props.destination ?? props.origin ?? { lat: 19.4326, lng: -99.1332 };
  return (
    <APIProvider apiKey={process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? ""} language="es" region="MX">
      <Map
        className="h-full w-full"
        defaultCenter={center}
        defaultZoom={15}
        gestureHandling="greedy"
        mapTypeControl={false}
        streetViewControl={false}
        fullscreenControl={false}
      >
        <RouteLayer origin={props.origin} destination={props.destination} path={props.path} />
        {props.origin && (
          <Marker
            position={props.origin}
            title="Tu ubicación"
            icon={{
              // google.maps.SymbolPath.CIRCLE (=0); el global `google` aún no existe en este render
              path: 0 as google.maps.SymbolPath,
              scale: 8,
              fillColor: "#2563eb",
              fillOpacity: 1,
              strokeColor: "#ffffff",
              strokeWeight: 3,
            }}
          />
        )}
        {props.destination && (
          <Marker position={props.destination} title={props.destinationName} label="P" />
        )}
      </Map>
    </APIProvider>
  );
}
