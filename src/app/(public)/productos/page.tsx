import Link from "next/link";
import { listProducts } from "@/lib/storefront/queries";
import { toStorefrontProduct } from "@/lib/storefront/serialize";
import ProductCard from "@/components/storefront/ProductCard";
import { ArrowLeft } from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata = { title: "Productos — Puestito" };

export default async function ProductosPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; categoria?: string; mercado?: string; orden?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page ?? 1) || 1);
  const sort = (["price_asc", "price_desc", "name", "newest"].includes(sp.orden ?? "")
    ? sp.orden
    : "newest") as "newest" | "price_asc" | "price_desc" | "name";

  const { products, total, pages } = await listProducts({
    q: sp.q,
    categoryId: sp.categoria,
    marketId: sp.mercado,
    sort,
    page,
    take: 24,
  });

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <Link href="/" className="inline-flex items-center gap-1 text-sm text-[#6E675A] hover:text-[#9A4A20] mb-4">
        <ArrowLeft size={16} /> Inicio
      </Link>
      <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#302D24]">
            {sp.q ? `Resultados para “${sp.q}”` : "Productos"}
          </h1>
          <p className="text-sm text-[#6E675A]">{total} productos</p>
        </div>
        <form className="flex gap-2" action="/productos" method="get">
          {sp.categoria && <input type="hidden" name="categoria" value={sp.categoria} />}
          {sp.q && <input type="hidden" name="q" value={sp.q} />}
          <select
            name="orden"
            defaultValue={sort}
            className="rounded-xl border border-[#D8CBB2] px-3 py-2 text-sm"
          >
            <option value="newest">Más recientes</option>
            <option value="price_asc">Precio: menor a mayor</option>
            <option value="price_desc">Precio: mayor a menor</option>
            <option value="name">Nombre A-Z</option>
          </select>
          <button className="rounded-xl bg-[#9A4A20] text-white px-4 py-2 text-sm font-semibold">
            Ordenar
          </button>
        </form>
      </div>

      {products.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#D8CBB2] p-12 text-center text-[#6E675A]">
          No se encontraron productos.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {products.map((p) => (
              <ProductCard key={p.id} product={toStorefrontProduct(p)} />
            ))}
          </div>
          {pages > 1 && (
            <div className="mt-8 flex items-center justify-center gap-2">
              {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
                <Link
                  key={n}
                  href={`/productos?page=${n}${sp.categoria ? `&categoria=${sp.categoria}` : ""}${sp.q ? `&q=${encodeURIComponent(sp.q)}` : ""}${sp.orden ? `&orden=${sp.orden}` : ""}`}
                  className={`w-9 h-9 rounded-lg text-sm font-medium flex items-center justify-center ${
                    n === page ? "bg-[#9A4A20] text-white" : "bg-white border border-[#E4D8C3] text-[#5C564A] hover:border-[#F3E9D7]0"
                  }`}
                >
                  {n}
                </Link>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
