import Link from "next/link";

export const dynamic = "force-static";

const CARDS = [
  {
    href: "/puesto",
    title: "Puesto",
    desc: "Panel del vendedor: cobrar, QR CoDi, ventas, inventario y caja.",
    cta: "Entrar como vendedor",
  },
  {
    href: "/admin",
    title: "Administración",
    desc: "Organizaciones, mercados, puestos, analítica y reportes.",
    cta: "Panel admin",
  },
  {
    href: "/mercados",
    title: "Mercados",
    desc: "Explora mercados y puestos registrados en Puestito.",
    cta: "Ver mercados",
  },
];

export default function HomePage() {
  return (
    <main className="min-h-screen bg-[#FFF9ED] text-[#202923]">
      <div className="mx-auto flex min-h-screen max-w-3xl flex-col items-center justify-center px-6 py-16 text-center">
        <div className="mb-4 grid h-16 w-16 place-items-center rounded-2xl bg-[#159B67] text-3xl font-bold text-white">
          P
        </div>
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">Puestito</h1>
        <p className="mt-3 max-w-xl text-lg text-stone-600">
          El poder de tu negocio, en la palma de tu mano. Cobra con CoDi,
          controla tu caja e inventario, y haz crecer tu puesto.
        </p>

        <div className="mt-10 grid w-full gap-4 sm:grid-cols-3">
          {CARDS.map((c) => (
            <Link
              key={c.href}
              href={c.href}
              className="group rounded-2xl border border-[#159B67]/20 bg-white p-6 text-left shadow-sm transition hover:border-[#159B67] hover:shadow-md"
            >
              <h2 className="text-lg font-semibold text-[#116149]">{c.title}</h2>
              <p className="mt-2 text-sm text-stone-600">{c.desc}</p>
              <span className="mt-4 inline-block text-sm font-medium text-[#159B67] group-hover:underline">
                {c.cta} →
              </span>
            </Link>
          ))}
        </div>

        <p className="mt-10 text-xs text-stone-400">
          ¿Eres vendedor? Entra por{" "}
          <Link href="/puesto/login" className="text-[#159B67] underline">
            /puesto/login
          </Link>
        </p>
      </div>
    </main>
  );
}
