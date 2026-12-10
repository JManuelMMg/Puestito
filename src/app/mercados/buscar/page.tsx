import Link from "next/link";
import { ChevronRight, Search } from "lucide-react";
import ProductSearch from "@/components/puestito/marketplace/ProductSearch";

export const dynamic = "force-dynamic";

export default async function BuscarPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; market?: string }>;
}) {
  const { q = "", market } = await searchParams;

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <nav className="flex items-center gap-1.5 text-xs text-stone-400 mb-4">
        <Link href="/mercados" className="hover:text-[#168653]">Mercados</Link>
        <ChevronRight size={12} />
        <span className="text-stone-600 font-medium">Buscar producto</span>
      </nav>

      <div className="flex items-center gap-3 mb-6">
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#168653] text-white shadow-sm">
          <Search size={22} />
        </span>
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#17221C]">¿Qué necesitas hoy?</h1>
          <p className="text-sm text-[#68756D]">
            Compara precios entre puestos y encuentra cómo llegar a cada uno.
          </p>
        </div>
      </div>

      <ProductSearch marketId={market || undefined} initialQuery={q} />
    </div>
  );
}
