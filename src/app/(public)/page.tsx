import Link from "next/link";
import { Suspense } from "react";
import { listMarkets, listCategories, listProducts } from "@/lib/storefront/queries";
import { toStorefrontProduct } from "@/lib/storefront/serialize";
import ProductCard from "@/components/storefront/ProductCard";
import HomeExperience, { MarketRow, type HomeTag, type Soy } from "@/components/puestito/home/HomeExperience";
import { displayFont } from "@/app/fonts";
import { unitShort } from "@/lib/units";
import { ArrowRight } from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Puestito — Compra y vende en tu mercado",
  description:
    "Productos de mercados y tianguis: pide en línea y recoge en el puesto. Y si tienes un puesto, cobra con CoDi y lleva tu inventario desde el celular.",
};

type Search = Promise<{ soy?: string }>;

async function HomeContent({ searchParams }: { searchParams: Search }) {
  const { soy } = await searchParams;
  const initial: Soy | null = soy === "comprador" || soy === "vendedor" ? soy : null;

  // Si la base de datos no responde, la portada sigue funcionando sin datos.
  const [markets, categories, promo, newest] = await Promise.all([
    listMarkets(),
    listCategories(),
    listProducts({ promo: true, take: 8, sort: "newest" }),
    listProducts({ take: 8, sort: "newest" }),
  ]).catch((e) => {
    console.error("[home] no se pudieron cargar los datos:", e instanceof Error ? e.message.split("\n").pop() : e);
    return [[], [], { products: [] }, { products: [] }] as unknown as [
      Awaited<ReturnType<typeof listMarkets>>,
      Awaited<ReturnType<typeof listCategories>>,
      Awaited<ReturnType<typeof listProducts>>,
      Awaited<ReturnType<typeof listProducts>>,
    ];
  });

  // Etiquetas colgantes: precios reales de hoy (ofertas primero).
  const seen = new Set<string>();
  const tags: HomeTag[] = [...promo.products, ...newest.products]
    .filter((p) => (seen.has(p.id) ? false : (seen.add(p.id), true)))
    .slice(0, 5)
    .map((p) => {
      const sp = toStorefrontProduct(p);
      return { id: sp.id, name: sp.name, price: sp.unitPrice, unit: unitShort(sp.unit), promo: sp.promoPrice != null };
    });

  return (
    <div className={displayFont.variable}>
      <HomeExperience
        initial={initial}
        tags={tags}
        categories={categories.map((c) => ({ id: c.id, name: c.name, count: c.productCount }))}
        marketCount={markets.length}
      />

      <div className="mx-auto max-w-6xl space-y-16 px-4 py-14 md:py-20">
        {promo.products.length > 0 && (
          <section aria-labelledby="ofertas">
            <SectionTitle id="ofertas" title="Ofertas de hoy" href="/ofertas" />
            <ProductGrid products={promo.products} />
          </section>
        )}

        {markets.length > 0 && (
          <section aria-labelledby="mercados" className="grid gap-8 md:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
            <div>
              <h2 id="mercados" className="font-display text-[clamp(1.75rem,3.4vw,2.5rem)] font-extrabold leading-[1.02] tracking-[-0.03em] text-[#302D24]">
                Mercados en Puestito
              </h2>
              <p className="mt-3 max-w-[40ch] text-[#6E675A]">
                Ve sus puestos, el mapa y cómo llegar sin salir de la app.
              </p>
              <Link href="/mercados" className="mt-5 inline-flex items-center gap-1.5 font-semibold text-[#B75D29] underline-offset-4 hover:underline">
                Ver todos <ArrowRight size={16} aria-hidden />
              </Link>
            </div>
            <div className="divide-y divide-[#302D24]/10 border-y border-[#302D24]/10 text-[#302D24]">
              {markets.slice(0, 6).map((m) => (
                <MarketRow key={m.id} id={m.id} name={m.name} address={m.address} stalls={m._count.stalls} />
              ))}
            </div>
          </section>
        )}

        <section aria-labelledby="novedades">
          <SectionTitle id="novedades" title="Recién llegados" href="/productos" />
          <ProductGrid products={newest.products} />
        </section>
      </div>
    </div>
  );
}

function SectionTitle({ id, title, href }: { id: string; title: string; href?: string }) {
  return (
    <div className="mb-6 flex items-end justify-between gap-4">
      <h2 id={id} className="font-display text-[clamp(1.75rem,3.4vw,2.5rem)] font-extrabold leading-[1.02] tracking-[-0.03em] text-[#302D24]">
        {title}
      </h2>
      {href && (
        <Link href={href} className="flex shrink-0 items-center gap-1 pb-1 text-sm font-semibold text-[#B75D29] underline-offset-4 hover:underline">
          Ver todo <ArrowRight size={14} aria-hidden />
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
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
      {products.map((p) => (
        <ProductCard key={p.id} product={toStorefrontProduct(p)} />
      ))}
    </div>
  );
}

export default function Home({ searchParams }: { searchParams: Search }) {
  return (
    <Suspense fallback={<div className="py-20 text-center text-[#6E675A]">Cargando…</div>}>
      <HomeContent searchParams={searchParams} />
    </Suspense>
  );
}
