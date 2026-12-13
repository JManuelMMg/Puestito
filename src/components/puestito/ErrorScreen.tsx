"use client";

import { useEffect } from "react";
import Link from "next/link";
import { RotateCw } from "lucide-react";
import { CanelitoSticker } from "@/components/puestito/canelito-sticker";

export interface ErrorScreenProps {
  error: unknown;
  /** Next 16: vuelve a pedir los datos y a pintar la sección. */
  retry?: () => void;
  /** Respaldo para versiones que solo pasan reset(). */
  reset?: () => void;
  /** A dónde lleva el botón secundario. */
  homeHref?: string;
  homeLabel?: string;
  /** Pantalla completa (fuera de un panel) o tarjeta dentro de la página. */
  fullScreen?: boolean;
}

/**
 * Pantalla de error común de Puestito: dice qué pasó en palabras simples, ofrece reintentar
 * y una salida segura. Muestra el código del error para que soporte lo encuentre en los registros,
 * nunca el mensaje técnico (puede traer datos internos).
 */
export default function ErrorScreen({ error, retry, reset, homeHref = "/", homeLabel = "Ir al inicio", fullScreen }: ErrorScreenProps) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const offline = typeof navigator !== "undefined" && navigator.onLine === false;
  const digest = error instanceof Error && "digest" in error ? String((error as Error & { digest?: string }).digest ?? "") : "";
  const again = retry ?? reset;

  return (
    <div className={fullScreen ? "flex min-h-[100dvh] items-center justify-center bg-[#F7F0E4] px-4" : "px-4 py-10"}>
      <div role="alert" className="mx-auto flex w-full max-w-md flex-col items-center rounded-3xl border-2 border-[#E4D3B3] bg-white p-8 text-center">
        <CanelitoSticker name={offline ? "sin-internet" : "error"} size={112} motion="wiggle" />
        <h1 className="mt-3 text-2xl font-extrabold text-[#302D24]">{offline ? "Te quedaste sin internet" : "Algo falló de nuestro lado"}</h1>
        <p className="mt-2 text-base leading-relaxed text-[#3D392F]">
          {offline
            ? "En cuanto vuelva la señal, toca «Intentar de nuevo». Lo que tenías guardado sigue aquí."
            : "No es tu culpa y no se perdió nada. Intenta de nuevo; si sigue pasando, avísanos."}
        </p>
        <div className="mt-6 flex w-full flex-col gap-2">
          {again && (
            <button
              type="button"
              onClick={() => again()}
              className="inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#B75D29] text-lg font-bold text-white hover:bg-[#8A4219]"
            >
              <RotateCw size={20} aria-hidden /> Intentar de nuevo
            </button>
          )}
          <Link href={homeHref} className="inline-flex min-h-12 w-full items-center justify-center rounded-2xl border-2 border-[#302D24]/20 text-base font-bold text-[#302D24]">
            {homeLabel}
          </Link>
        </div>
        {digest && <p className="mt-4 text-xs text-[#6B6457]">Código para soporte: {digest}</p>}
      </div>
    </div>
  );
}
