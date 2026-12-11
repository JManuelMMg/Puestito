"use client";

import dynamic from "next/dynamic";

const MarketMapInner = dynamic(() => import("./MarketMapInner"), {
  ssr: false,
  loading: () => (
    <div className="h-full w-full animate-pulse bg-[#EFE3C9]" />
  ),
});
const GoogleMarketMapInner = dynamic(() => import("./GoogleMarketMapInner"), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse bg-[#EDF1EE]" />,
});

export interface MarketMapProps {
  lat: number;
  lng: number;
  title: string;
  subtitle?: string | null;
  zoom?: number;
  /** Ruta interna para "Cómo llegar" (ver inAppDirectionsHref). */
  directionsUrl?: string | null;
  /** Vista inicial: mapa de calles o satélite. */
  initialView?: "map" | "satellite";
}

export default function MarketMap(props: MarketMapProps) {
  if (process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY) {
    return <GoogleMarketMapInner {...props} />;
  }
  return <MarketMapInner {...props} />;
}
