"use client";

import { useState } from "react";
import { Check, PenLine, Ruler, Trash2, Undo2, X } from "lucide-react";
import { polygonAreaM2, polygonDimensions, rectangleAround } from "@/lib/geo";
import { SELLER_SPACE_LIMITS } from "@/lib/stall-space";
import type { LatLng } from "./StallLocationMapInner";

type Mode = "idle" | "measures" | "corners";

export interface StallShapeControlsProps {
  /** Dónde está el pin: ahí se pone el rectángulo de medidas. */
  pin: LatLng | null;
  shape: LatLng[] | null;
  onShape: (shape: LatLng[] | null) => void;
  /** Trazo por esquinas en curso (lo dibuja el mapa). */
  draft: LatLng[] | null;
  onDraft: (draft: LatLng[] | null) => void;
  /** Medido por la administración: solo se muestra. */
  locked?: boolean;
  /** Tamaño de letra grande para el registro (pantallas de teléfono). */
  large?: boolean;
}

const fmt = (n: number) => n.toLocaleString("es-MX", { maximumFractionDigits: 1 });

/**
 * Controles para que el vendedor trace el contorno de su puesto: con sus medidas
 * (frente × fondo y giro) o tocando cada esquina en el mapa. El área sale sola.
 */
export default function StallShapeControls({ pin, shape, onShape, draft, onDraft, locked, large }: StallShapeControlsProps) {
  const [mode, setMode] = useState<Mode>(draft ? "corners" : "idle");
  const [front, setFront] = useState("3");
  const [depth, setDepth] = useState("2");
  const [turn, setTurn] = useState(0);

  const text = large ? "text-lg" : "text-base";
  const btn = `puestito-focus inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border-2 px-4 font-bold ${text} disabled:opacity-50`;
  const ghost = `${btn} border-[#302D24] bg-white text-[#302D24]`;
  const solid = `${btn} border-[#302D24] bg-[#302D24] text-white`;

  if (shape && shape.length >= 3 && mode !== "measures") {
    const area = polygonAreaM2(shape);
    const d = polygonDimensions(shape);
    return (
      <div className={`rounded-2xl border-2 border-[#E4D3B3] bg-white p-4 ${text}`}>
        <p className="text-sm font-bold uppercase tracking-wide text-[#7A6A4F]">Tamaño de tu puesto</p>
        <p className="mt-1 text-2xl font-extrabold text-[#302D24]">{fmt(area)} m²</p>
        <p className="text-[#3D392F]">
          Mide {fmt(Math.max(d.width, d.length))} m × {fmt(Math.min(d.width, d.length))} m
        </p>
        {locked ? (
          <p className="mt-2 text-[#3D392F]">La administración del mercado ya midió tu puesto. Si algo no cuadra, pídele que lo ajuste.</p>
        ) : (
          <>
            <p className="mt-2 text-[#3D392F]">Arrastra los círculos blancos para afinar las esquinas, o mueve el pin para cambiarlo de lugar.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className={ghost} onClick={() => setMode("measures")}>
                <Ruler size={18} aria-hidden /> Cambiar medidas
              </button>
              <button
                type="button"
                className={ghost}
                onClick={() => {
                  onShape(null);
                  setMode("idle");
                }}
              >
                <Trash2 size={18} aria-hidden /> Borrar trazo
              </button>
            </div>
          </>
        )}
      </div>
    );
  }

  if (mode === "corners") {
    const n = draft?.length ?? 0;
    return (
      <div className={`rounded-2xl border-2 border-[#B75D29] bg-[#FFF8EE] p-4 ${text}`} aria-live="polite">
        <p className="font-bold text-[#302D24]">
          {n === 0 ? "Toca en el mapa la primera esquina de tu puesto." : n < 3 ? `Llevas ${n} esquina${n > 1 ? "s" : ""}. Toca la siguiente.` : `Llevas ${n} esquinas. Toca otra o termina.`}
        </p>
        <p className="mt-1 text-[#3D392F]">Ve en orden, dando la vuelta a tu puesto. Acerca el mapa para que quede justo.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className={solid} disabled={n < 3} onClick={() => { onShape(draft); onDraft(null); setMode("idle"); }}>
            <Check size={18} aria-hidden /> Terminar
          </button>
          <button type="button" className={ghost} disabled={n === 0} onClick={() => onDraft((draft ?? []).slice(0, -1))}>
            <Undo2 size={18} aria-hidden /> Deshacer
          </button>
          <button type="button" className={ghost} onClick={() => { onDraft(null); setMode("idle"); }}>
            <X size={18} aria-hidden /> Cancelar
          </button>
        </div>
        {n >= SELLER_SPACE_LIMITS.maxVertices && <p className="mt-2 font-semibold text-[#6B4A12]">Ya son {n} esquinas: toca «Terminar».</p>}
      </div>
    );
  }

  if (mode === "measures") {
    const w = Number(front.replace(",", "."));
    const l = Number(depth.replace(",", "."));
    const valid = w > 0 && l > 0 && w * l <= SELLER_SPACE_LIMITS.maxM2 && w * l >= SELLER_SPACE_LIMITS.minM2;
    const field = `puestito-focus mt-1 min-h-12 w-full rounded-xl border-2 border-[#E4D3B3] bg-white px-3 ${text}`;
    const apply = (rot = turn) => {
      if (!pin || !valid) return;
      onShape(rectangleAround(pin, w, l, rot));
    };
    return (
      <div className={`rounded-2xl border-2 border-[#E4D3B3] bg-white p-4 ${text}`}>
        <p className="font-bold text-[#302D24]">Pon las medidas de tu puesto</p>
        <div className="mt-2 grid grid-cols-2 gap-3">
          <label className="font-semibold">
            Frente (m)
            <input className={field} inputMode="decimal" value={front} onChange={(e) => setFront(e.target.value)} />
          </label>
          <label className="font-semibold">
            Fondo (m)
            <input className={field} inputMode="decimal" value={depth} onChange={(e) => setDepth(e.target.value)} />
          </label>
        </div>
        <label className="mt-3 block font-semibold">
          Giro: {turn}°
          <input
            type="range"
            min={-90}
            max={90}
            step={5}
            value={turn}
            onChange={(e) => {
              const r = Number(e.target.value);
              setTurn(r);
              if (shape) apply(r);
            }}
            className="mt-1 w-full accent-[#B75D29]"
          />
        </label>
        <p className="mt-1 text-[#3D392F]">
          {!pin
            ? "Primero marca en el mapa dónde está tu puesto."
            : valid
              ? `Son ${fmt(w * l)} m². Gíralo hasta que quede alineado con el pasillo.`
              : `Revisa las medidas: tu puesto debe medir entre ${SELLER_SPACE_LIMITS.minM2} y ${SELLER_SPACE_LIMITS.maxM2} m².`}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className={solid} disabled={!pin || !valid} onClick={() => { apply(); setMode("idle"); }}>
            <Check size={18} aria-hidden /> Listo
          </button>
          <button type="button" className={ghost} onClick={() => setMode("idle")}>
            <X size={18} aria-hidden /> Cancelar
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={`rounded-2xl border-2 border-dashed border-[#E4D3B3] bg-white/70 p-4 ${text}`}>
      <p className="font-bold text-[#302D24]">¿Quieres trazar el tamaño de tu puesto?</p>
      <p className="mt-1 text-[#3D392F]">Así tus clientes ven exactamente dónde estás y cuánto mide. Es opcional.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={ghost} disabled={!pin} onClick={() => setMode("measures")}>
          <Ruler size={18} aria-hidden /> Con mis medidas
        </button>
        <button type="button" className={ghost} onClick={() => { onDraft([]); setMode("corners"); }}>
          <PenLine size={18} aria-hidden /> Marcar esquinas
        </button>
      </div>
      {!pin && <p className="mt-2 text-sm text-[#7A6A4F]">Para usar tus medidas, primero marca tu puesto en el mapa.</p>}
    </div>
  );
}
