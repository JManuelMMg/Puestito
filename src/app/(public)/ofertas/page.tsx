import Link from "next/link";
import { listProducts } from "@/lib/storefront/queries";
import { toStorefrontProduct } from "@/lib/storefront/serialize";
import ProductCard from "@/components/storefront/ProductCard";
import { ArrowLeft, Tag } from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata = { title: "Ofertas — Puestito" };

export default async function OfertasPage() {
  const { products } = await listProducts({ promo: true, take: 48, sort: "newest" });

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <Link href="/" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-emerald-700 mb-4">
        <ArrowLeft size={16} /> Inicio
      </Link>
      <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2 mb-6">
        <Tag className="text-red-500" size={22} /> Ofertas
      </h1>
      {products.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-gray-300 p-12 text-center text-gray-500">
          No hay ofertas activas por ahora.
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {products.map((p) => (
            <ProductCard key={p.id} product={toStorefrontProduct(p)} />
          ))}
        </div>
      )}
    </div>
  );
}
