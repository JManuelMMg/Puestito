import Link from "next/link";
import { MapPin, ArrowLeft, Store } from "lucide-react";

export default function NotFound() {
  return (
    <div className="min-h-[70vh] flex items-center justify-center bg-[#F7F0E4] px-4">
      <div className="text-center max-w-sm">
        <div className="mx-auto w-16 h-16 rounded-2xl bg-[#F3E9D7] grid place-items-center mb-5">
          <MapPin size={28} className="text-[#B75D29]" />
        </div>
        <p className="text-5xl font-extrabold tracking-tight text-[#B75D29] tnum">404</p>
        <h1 className="mt-2 text-xl font-bold text-[#302D24]">Esta página no existe</h1>
        <p className="mt-2 text-sm text-[#6E675A] leading-relaxed">
          La dirección que buscas no está en ningún puesto. Puede que el enlace
          esté roto o que la página se haya movido.
        </p>
        <div className="mt-6 flex flex-col sm:flex-row gap-2 justify-center">
          <Link
            href="/mercados"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#B75D29] px-5 py-3 text-sm font-semibold text-white shadow-[0_2px_8px_rgba(22,134,83,0.3)] hover:bg-[#302D24] transition-colors"
          >
            <Store size={16} /> Explorar mercados
          </Link>
          <Link
            href="/puesto"
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#E4D8C3] bg-white px-5 py-3 text-sm font-semibold text-[#302D24] hover:bg-[#F3E9D7] transition-colors"
          >
            <ArrowLeft size={16} /> Ir a mi puesto
          </Link>
        </div>
      </div>
    </div>
  );
}
