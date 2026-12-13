import type { Metadata } from "next";
import Link from "next/link";
import { Store, Home } from "lucide-react";
import { CanelitoSticker } from "@/components/puestito/canelito-sticker";

export const metadata: Metadata = {
  title: "Página no encontrada · Puestito",
  robots: { index: false },
};

/** 404 para cualquier dirección fuera de la tienda (panel del vendedor, admin, enlaces viejos). */
export default function NotFound() {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-[#F7F0E4] px-4">
      <div className="max-w-sm text-center">
        <CanelitoSticker name="buscando" size={128} motion="float" className="mx-auto mb-3" />
        <p className="tnum text-5xl font-extrabold tracking-tight text-[#B75D29]">404</p>
        <h1 className="mt-2 text-2xl font-extrabold text-[#302D24]">Esta página no existe</h1>
        <p className="mt-2 text-base leading-relaxed text-[#3D392F]">
          Canelito buscó en todos los pasillos y no la encontró. Puede que el enlace esté incompleto o que la página se haya movido.
        </p>
        <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
          <Link
            href="/mercados"
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#B75D29] px-5 text-base font-bold text-white transition-colors hover:bg-[#8A4219]"
          >
            <Store size={18} aria-hidden /> Explorar mercados
          </Link>
          <Link
            href="/"
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border-2 border-[#302D24]/20 bg-white px-5 text-base font-bold text-[#302D24] transition-colors hover:bg-[#F3E9D7]"
          >
            <Home size={18} aria-hidden /> Ir al inicio
          </Link>
        </div>
        <p className="mt-5 text-sm text-[#6B6457]">
          ¿Vendes en Puestito? <Link href="/puesto" className="font-semibold text-[#B75D29] underline underline-offset-2">Entra a tu puesto</Link> · <Link href="/ayuda" className="font-semibold text-[#B75D29] underline underline-offset-2">Ayuda</Link>
        </p>
      </div>
    </div>
  );
}
