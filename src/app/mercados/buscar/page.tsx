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
        <span className="grid h-11 w-11 place-items-center rounded-2xl bg-[#168653]/10 text-[#168653]">
          <Search size={20} />
        </span>
        <div>
          <h1 className="text-2xl font-bold text-[#17221C]">¿Qué necesitas hoy?</h1>
          <p className="text-sm text-stone-500">
            Compara precios entre puestos y encuentra cómo llegar a cada uno.
          </p>
        </div>
      </div>

      <ProductSearch marketId={market || undefined} initialQuery={q} />
    </div>
  );
}
