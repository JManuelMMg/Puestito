import Link from "next/link";
import { Suspense } from "react";
import { listMarkets, listCategories, listProducts } from "@/lib/storefront/queries";
import { toStorefrontProduct } from "@/lib/storefront/serialize";
import ProductCard from "@/components/storefront/ProductCard";
import { MapPin, ArrowRight, Tag } from "lucide-react";
import { fmtMXN } from "@/lib/format";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Puestito — Compra en tu mercado",
  description: "Productos de mercados y tianguis. Pide en línea y recoge en el puesto.",
};

async function HomeContent() {
  const [markets, categories, promo, newest] = await Promise.all([
    listMarkets(),
    listCategories(),
    listProducts({ promo: true, take: 8, sort: "newest" }),
    listProducts({ take: 8, sort: "newest" }),
  ]);

  return (
    <div className="space-y-10">
      {/* Hero */}
      <section className="rounded-3xl bg-gradient-to-br from-emerald-700 to-emerald-900 text-white px-6 py-10 md:px-12 md:py-14">
        <h1 className="text-3xl md:text-4xl font-bold tracking-tight max-w-xl">
          Compra en tu mercado, directo del puesto
        </h1>
        <p className="mt-3 text-emerald-100 max-w-lg">
          Explora productos de mercados populares, arma tu pedido y recoge en el puesto o paga por CoDi.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href="/categorias"
            className="inline-flex items-center gap-2 rounded-xl bg-white text-emerald-900 px-5 py-3 text-sm font-semibold hover:bg-emerald-50 transition-colors"
          >
            Ver catálogo <ArrowRight size={16} />
          </Link>
          <Link
            href="/mercados"
            className="inline-flex items-center gap-2 rounded-xl border border-white/40 text-white px-5 py-3 text-sm font-semibold hover:bg-white/10 transition-colors"
          >
            Explorar mercados
          </Link>
        </div>
      </section>

      {/* Mercados */}
      {markets.length > 0 && (
        <section>
          <SectionTitle title="Mercados" href="/mercados" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {markets.slice(0, 6).map((m) => (
              <Link
                key={m.id}
                href={`/mercados/${m.id}`}
                className="group bg-white rounded-2xl border border-gray-200 p-4 hover:shadow-md transition-shadow"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="font-semibold text-gray-900 truncate group-hover:text-emerald-700">
                      {m.name}
                    </h3>
                    {m.address && (
                      <p className="mt-1 flex items-center gap-1 text-xs text-gray-500 truncate">
                        <MapPin size={12} /> {m.address}
                      </p>
                    )}
                    <p className="mt-1 text-xs text-gray-400">
                      {m._count.stalls} puestos activos
                    </p>
                  </div>
                  <ArrowRight size={16} className="text-gray-300 group-hover:text-emerald-600 shrink-0 mt-1" />
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Categorías */}
      {categories.length > 0 && (
        <section>
          <SectionTitle title="Categorías" href="/categorias" />
          <div className="flex flex-wrap gap-2">
            {categories.map((c) => (
              <Link
                key={c.id}
                href={`/categorias?categoria=${c.id}`}
                className="rounded-full border border-gray-200 bg-white px-4 py-2 text-sm text-gray-700 hover:border-emerald-500 hover:text-emerald-700 transition-colors"
              >
                {c.name}
                <span className="ml-1.5 text-xs text-gray-400">{c.productCount}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Ofertas */}
      {promo.products.length > 0 && (
        <section>
          <SectionTitle title="Ofertas" icon={<Tag size={16} className="text-red-500" />} href="/ofertas" />
          <ProductGrid products={promo.products} />
        </section>
      )}

      {/* Novedades */}
      <section>
        <SectionTitle title="Novedades" href="/productos" />
        <ProductGrid products={newest.products} />
      </section>
    </div>
  );
}

function SectionTitle({ title, href, icon }: { title: string; href?: string; icon?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between mb-4">
      <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
        {icon}
        {title}
      </h2>
      {href && (
        <Link href={href} className="text-sm text-emerald-700 hover:underline flex items-center gap-1">
          Ver todo <ArrowRight size={14} />
        </Link>
      )}
    </div>
  );
}

function ProductGrid({ products }: { products: Parameters<typeof toStorefrontProduct>[0][] }) {
  if (products.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-gray-300 p-10 text-center text-gray-500">
        Aún no hay productos publicados.
      </div>
    );
  }
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
      {products.map((p) => (
        <ProductCard key={p.id} product={toStorefrontProduct(p)} />
      ))}
    </div>
  );
}

export default function Home() {
  return (
    <Suspense fallback={<div className="py-20 text-center text-gray-400">Cargando…</div>}>
      <HomeContent />
    </Suspense>
  );
}
