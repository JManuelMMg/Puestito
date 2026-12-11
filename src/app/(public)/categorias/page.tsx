import Link from "next/link";
import { listCategories } from "@/lib/storefront/queries";
import { ArrowLeft } from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata = { title: "Categorías — Puestito" };

export default async function CategoriasPage() {
  const categories = await listCategories();

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      <Link href="/" className="inline-flex items-center gap-1 text-sm text-[#6E675A] hover:text-[#9A4A20] mb-6">
        <ArrowLeft size={16} /> Inicio
      </Link>
      <h1 className="text-2xl font-bold text-[#302D24] mb-6">Categorías</h1>
      {categories.length === 0 ? (
        <p className="text-[#6E675A]">No hay categorías disponibles.</p>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {categories.map((c) => (
            <Link
              key={c.id}
              href={`/productos?categoria=${c.id}`}
              className="bg-white rounded-2xl border border-[#E4D8C3] p-4 hover:border-[#F3E9D7]0 hover:shadow-sm transition-all"
            >
              <p className="font-semibold text-[#302D24]">{c.name}</p>
              <p className="text-xs text-[#A79B85] mt-1">{c.productCount} productos</p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
