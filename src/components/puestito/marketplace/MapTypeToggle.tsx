"use client";

import { Map as MapIcon, Satellite } from "lucide-react";

export type MapView = "map" | "satellite";

/** Selector flotante Mapa / Satélite para los mapas de Puestito. */
export default function MapTypeToggle({
  value,
  onChange,
}: {
  value: MapView;
  onChange: (v: MapView) => void;
}) {
  const options: { v: MapView; label: string; Icon: typeof MapIcon }[] = [
    { v: "map", label: "Mapa", Icon: MapIcon },
    { v: "satellite", label: "Satélite", Icon: Satellite },
  ];
  return (
    <div
      role="radiogroup"
      aria-label="Tipo de mapa"
      className="absolute left-3 top-3 z-[1000] inline-flex rounded-full border border-[#E4D8C3] bg-white/95 p-0.5 text-xs font-bold shadow-md backdrop-blur"
    >
      {options.map(({ v, label, Icon }) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={value === v}
          onClick={() => onChange(v)}
          className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 transition ${
            value === v ? "bg-[#302D24] text-white" : "text-[#302D24] hover:text-[#B75D29]"
          }`}
        >
          <Icon size={13} /> {label}
        </button>
      ))}
    </div>
  );
}
