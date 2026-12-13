"use client";

import dynamic from "next/dynamic";
import type { MarketBoundaryPickerProps } from "./MarketBoundaryPickerInner";

export type { MarketPlace } from "./MarketBoundaryPickerInner";

const Inner = dynamic(() => import("./MarketBoundaryPickerInner"), {
  ssr: false,
  loading: () => <div className="h-[420px] w-full animate-pulse rounded-2xl bg-[#EFE3C9]" />,
});

/** Ubica el mercado en Google Maps y delimita su contorno (sugerido o a mano) al crearlo. */
export default function MarketBoundaryPicker(props: MarketBoundaryPickerProps) {
  if (!process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY) {
    return (
      <p className="rounded-2xl border border-[#E4D8C3] bg-white p-4 text-sm">
        Para ubicar el mercado se necesita Google Maps: configura <code>NEXT_PUBLIC_GOOGLE_MAPS_API_KEY</code>.
      </p>
    );
  }
  return <Inner {...props} />;
}
