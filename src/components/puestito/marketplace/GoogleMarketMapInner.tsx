"use client";

import { useState } from "react";
import { APIProvider, InfoWindow, Map, Marker } from "@vis.gl/react-google-maps";
import type { MarketMapProps } from "./MarketMap";
import MapTypeToggle, { type MapView } from "./MapTypeToggle";

export default function GoogleMarketMapInner({
  lat,
  lng,
  title,
  subtitle,
  zoom = 17,
  directionsUrl,
  initialView = "map",
}: MarketMapProps) {
  const [infoOpen, setInfoOpen] = useState(false);
  const [view, setView] = useState<MapView>(initialView);
  const center = { lat, lng };

  return (
    <APIProvider apiKey={process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? ""}>
      <div className="relative h-full w-full">
      <MapTypeToggle value={view} onChange={setView} />
      <Map
        className="h-full w-full"
        mapTypeId={view === "satellite" ? "hybrid" : "roadmap"}
        tilt={0}
        defaultCenter={center}
        defaultZoom={zoom}
        gestureHandling="greedy"
        mapTypeControl={false}
        streetViewControl={false}
      >
        <Marker
          position={center}
          title={title}
          onClick={() => setInfoOpen(true)}
        />
        {infoOpen && (
          <InfoWindow position={center} onCloseClick={() => setInfoOpen(false)}>
            <div className="min-w-[180px]">
              <p className="font-bold text-[#17221C] text-sm leading-tight">{title}</p>
              {subtitle && <p className="text-xs text-stone-500 mt-1">{subtitle}</p>}
              <div className="mt-2 flex gap-2 text-xs font-semibold">
                {directionsUrl && (
                  <a
                    href={directionsUrl}
                    className="text-[#168653] hover:underline"
                  >
                    Cómo llegar →
                  </a>
                )}
              </div>
            </div>
          </InfoWindow>
        )}
      </Map>
      </div>
    </APIProvider>
  );
}
