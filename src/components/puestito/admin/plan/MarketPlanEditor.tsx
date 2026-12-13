"use client";

import dynamic from "next/dynamic";
import type { MarketPlanEditorProps } from "./MarketPlanEditorInner";

const Inner = dynamic(() => import("./MarketPlanEditorInner"), {
  ssr: false,
  loading: () => <div className="h-[70vh] min-h-[420px] w-full animate-pulse rounded-2xl bg-[#EFE3C9]" />,
});

/** Editor del plano del mercado sobre el satélite de Google Maps. */
export default function MarketPlanEditor(props: MarketPlanEditorProps) {
  if (!process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY) {
    return (
      <p className="rounded-2xl border border-[#E4D8C3] bg-white p-4 text-sm">
        Para dibujar el plano se necesita Google Maps: configura <code>NEXT_PUBLIC_GOOGLE_MAPS_API_KEY</code>.
      </p>
    );
  }
  return <Inner {...props} />;
}
