import Link from "next/link";
import { searchStore } from "@/lib/storefront/queries";
import { toStorefrontProduct } from "@/lib/storefront/serialize";
import ProductCard from "@/components/storefront/ProductCard";
import { ArrowLeft, Store } from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata = { title: "Buscar — Puestito" };

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  const query = q?.trim() ?? "";
  const { products, stalls } = await searchStore(query, 24);

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <Link href="/" className="inline-flex items-center gap-1 text-sm text-[#6E675A] hover:text-[#9A4A20] mb-4">
        <ArrowLeft size={16} /> Inicio
      </Link>
      <h1 className="text-2xl font-bold text-[#302D24] mb-1">
        {query ? `Resultados para “${query}”` : "Buscar"}
      </h1>
      <p className="text-sm text-[#6E675A] mb-6">
        {query ? `${products.length} productos · ${stalls.length} puestos` : "Escribe algo para buscar"}
      </p>

      {query.length >= 2 && (
        <>
          {stalls.length > 0 && (
            <section className="mb-8">
              <h2 className="text-lg font-bold text-[#302D24] mb-3 flex items-center gap-2">
                <Store size={18} className="text-[#9A4A20]" /> Puestos
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {stalls.map((s) => (
                  <Link
                    key={s.id}
                    href={`/mercados/${s.market.id}/puestos/${s.id}`}
                    className="bg-white rounded-2xl border border-[#E4D8C3] p-4 hover:border-[#F3E9D7]0 transition-colors"
                  >
                    <p className="font-semibold text-[#302D24]">
                      Puesto {s.number} — {s.name}
                    </p>
                    <p className="text-sm text-[#6E675A]">{s.market.name}</p>
                  </Link>
                ))}
              </div>
            </section>
          )}

          <section>
            <h2 className="text-lg font-bold text-[#302D24] mb-3">Productos</h2>
            {products.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#D8CBB2] p-12 text-center text-[#6E675A]">
                Sin resultados para “{query}”.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                {products.map((p) => (
                  <ProductCard key={p.id} product={toStorefrontProduct(p)} />
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
