import Link from "next/link";
import { Suspense } from "react";
import { listMarkets, listCategories, listProducts } from "@/lib/storefront/queries";
import { toStorefrontProduct } from "@/lib/storefront/serialize";
import ProductCard from "@/components/storefront/ProductCard";
import { MapPin, ArrowRight, Tag } from "lucide-react";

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
      <section className="rounded-3xl bg-[#302D24] text-[#EFE3C9] px-6 py-10 md:px-12 md:py-14">
        <h1 className="text-3xl md:text-4xl font-bold tracking-tight max-w-xl">
          Compra en tu mercado, directo del puesto
        </h1>
        <p className="mt-3 text-[#EFE3C9]/80 max-w-lg">
          Explora productos de mercados populares, arma tu pedido y recoge en el puesto o paga por CoDi.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href="/productos"
            className="inline-flex items-center gap-2 rounded-xl bg-[#B75D29] text-white px-5 py-3 text-sm font-semibold hover:bg-[#9A4A20] transition-colors"
          >
            Ver catálogo <ArrowRight size={16} />
          </Link>
          <Link
            href="/mercados"
            className="inline-flex items-center gap-2 rounded-xl border border-[#EFE3C9]/40 text-[#EFE3C9] px-5 py-3 text-sm font-semibold hover:bg-white/10 transition-colors"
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
                className="group bg-white rounded-2xl border border-[#E4D8C3] p-4 hover:shadow-md transition-shadow"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="font-semibold text-[#302D24] truncate group-hover:text-[#B75D29]">
                      {m.name}
                    </h3>
                    {m.address && (
                      <p className="mt-1 flex items-center gap-1 text-xs text-[#6E675A] truncate">
                        <MapPin size={12} /> {m.address}
                      </p>
                    )}
                    <p className="mt-1 text-xs text-[#A79B85]">
                      {m._count.stalls} puestos activos
                    </p>
                  </div>
                  <ArrowRight size={16} className="text-[#D8CBB2] group-hover:text-[#B75D29] shrink-0 mt-1" />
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
                className="rounded-full border border-[#E4D8C3] bg-white px-4 py-2 text-sm text-[#302D24] hover:border-[#B75D29] hover:text-[#B75D29] transition-colors"
              >
                {c.name}
                <span className="ml-1.5 text-xs text-[#A79B85]">{c.productCount}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Ofertas */}
      {promo.products.length > 0 && (
        <section>
          <SectionTitle title="Ofertas" icon={<Tag size={16} className="text-[#D99D48]" />} href="/ofertas" />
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
      <h2 className="text-lg font-bold text-[#302D24] flex items-center gap-2">
        {icon}
        {title}
      </h2>
      {href && (
        <Link href={href} className="text-sm text-[#B75D29] hover:underline flex items-center gap-1 font-medium">
          Ver todo <ArrowRight size={14} />
        </Link>
      )}
    </div>
  );
}

function ProductGrid({ products }: { products: Parameters<typeof toStorefrontProduct>[0][] }) {
  if (products.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-[#E4D8C3] p-10 text-center text-[#6E675A]">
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
    <Suspense fallback={<div className="py-20 text-center text-[#6E675A]">Cargando…</div>}>
      <HomeContent />
    </Suspense>
  );
}
