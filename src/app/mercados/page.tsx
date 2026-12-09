import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { Card } from "@/components/puestito/ui";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Mercados — Puestito",
  description: "Descubre mercados, puestos y productos cerca de ti.",
};

export default async function MercadosPage() {
  const markets = await prisma.market.findMany({
    where: { status: "ACTIVE" },
    include: {
      organization: { select: { name: true } },
      _count: { select: { stalls: true } },
      stalls: {
        where: { status: "ACTIVE" },
        take: 6,
        include: {
          merchant: { include: { user: { select: { name: true } } } },
          products: { where: { status: "ACTIVE" }, take: 3, orderBy: { createdAt: "desc" } },
        },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 12,
  });

  return (
    <div className="min-h-screen bg-[#FFF9ED]">
      <header className="bg-white border-b border-[#e7ded0] px-4 py-4">
        <div className="max-w-5xl mx-auto flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 font-bold text-lg">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#159B67] text-white">P</span>
            Puestito Mercados
          </Link>
          <Link href="/puesto/login" className="text-sm text-[#159B67] font-medium">Soy vendedor</Link>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-8">
        <h1 className="text-2xl font-bold text-[#202923] mb-1">Mercados populares</h1>
        <p className="text-stone-500 mb-6">Explora puestos y productos de mercados registrados en Puestito.</p>

        {markets.length === 0 ? (
          <Card className="p-10 text-center text-stone-400">
            Aún no hay mercados publicados. Vuelve pronto.
          </Card>
        ) : (
          <div className="space-y-8">
            {markets.map((m) => (
              <section key={m.id}>
                <div className="flex items-baseline justify-between mb-3">
                  <h2 className="text-lg font-bold">{m.name}</h2>
                  <span className="text-xs text-stone-400">{m._count.stalls} puestos · {m.organization.name}</span>
                </div>
                {m.address && <p className="text-sm text-stone-500 mb-3">📍 {m.address}</p>}
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {m.stalls.map((s) => (
                    <Card key={s.id} className="p-4">
                      <p className="font-semibold text-sm">#{s.number} · {s.name}</p>
                      <p className="text-xs text-stone-400 mt-0.5">{s.merchant?.user?.name ?? "Comerciante"}</p>
                      <div className="mt-2 space-y-1">
                        {s.products.slice(0, 3).map((p) => (
                          <p key={p.id} className="text-xs text-stone-600 flex justify-between">
                            <span className="truncate">{p.name}</span>
                            <span className="font-medium">${Number(p.price).toFixed(2)}</span>
                          </p>
                        ))}
                      </div>
                    </Card>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
