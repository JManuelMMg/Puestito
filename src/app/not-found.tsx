import Link from "next/link";
import { MapPin, ArrowLeft, Store } from "lucide-react";

export default function NotFound() {
  return (
    <div className="min-h-[70vh] flex items-center justify-center bg-[#F7F9F7] px-4">
      <div className="text-center max-w-sm">
        <div className="mx-auto w-16 h-16 rounded-2xl bg-[#E8F5EE] grid place-items-center mb-5">
          <MapPin size={28} className="text-[#168653]" />
        </div>
        <p className="text-5xl font-extrabold tracking-tight text-[#168653] tnum">404</p>
        <h1 className="mt-2 text-xl font-bold text-[#17221C]">Esta página no existe</h1>
        <p className="mt-2 text-sm text-[#68756D] leading-relaxed">
          La dirección que buscas no está en ningún puesto. Puede que el enlace
          esté roto o que la página se haya movido.
        </p>
        <div className="mt-6 flex flex-col sm:flex-row gap-2 justify-center">
          <Link
            href="/mercados"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#168653] px-5 py-3 text-sm font-semibold text-white shadow-[0_2px_8px_rgba(22,134,83,0.3)] hover:bg-[#105C3B] transition-colors"
          >
            <Store size={16} /> Explorar mercados
          </Link>
          <Link
            href="/puesto"
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#E4E9E6] bg-white px-5 py-3 text-sm font-semibold text-[#17221C] hover:bg-[#E8F5EE] transition-colors"
          >
            <ArrowLeft size={16} /> Ir a mi puesto
          </Link>
        </div>
      </div>
    </div>
  );
}
