import Link from "next/link";
import { listCategories } from "@/lib/storefront/queries";
import { ArrowLeft } from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata = { title: "Categorías — Puestito" };

export default async function CategoriasPage() {
  const categories = await listCategories();

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      <Link href="/" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-emerald-700 mb-6">
        <ArrowLeft size={16} /> Inicio
      </Link>
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Categorías</h1>
      {categories.length === 0 ? (
        <p className="text-gray-500">No hay categorías disponibles.</p>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {categories.map((c) => (
            <Link
              key={c.id}
              href={`/productos?categoria=${c.id}`}
              className="bg-white rounded-2xl border border-gray-200 p-4 hover:border-emerald-500 hover:shadow-sm transition-all"
            >
              <p className="font-semibold text-gray-900">{c.name}</p>
              <p className="text-xs text-gray-400 mt-1">{c.productCount} productos</p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
