"use client";

import dynamic from "next/dynamic";

const MarketMapInner = dynamic(() => import("./MarketMapInner"), {
  ssr: false,
  loading: () => (
    <div className="h-full w-full animate-pulse bg-[#EFE3C9]" />
  ),
});

export interface MarketMapProps {
  lat: number;
  lng: number;
  title: string;
  subtitle?: string | null;
  zoom?: number;
  /** URL externa para "Cómo llegar" (Google Maps / OSM). */
  directionsUrl?: string | null;
}

export default function MarketMap(props: MarketMapProps) {
  return <MarketMapInner {...props} />;
}
