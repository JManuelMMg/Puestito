import Link from "next/link";
import { Store, UserRound, Search } from "lucide-react";

export const metadata = {
  title: { default: "Puestito Mercados", template: "%s · Puestito Mercados" },
};

export default function MercadosLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[#F7F9F7] flex flex-col">
      {/* Top bar estilo storefront */}
      <div className="bg-[#105C3B] text-white/90 text-xs">
        <div className="max-w-6xl mx-auto px-4 py-1.5 flex items-center justify-between">
          <span>El poder de tu negocio, en la palma de tu mano</span>
          <span className="hidden sm:inline">Mercados populares de México</span>
        </div>
      </div>

      <header className="bg-white/90 backdrop-blur-md border-b border-[#E4E9E6] sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center gap-4">
          <Link href="/mercados" className="flex items-center gap-2 shrink-0">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#168653] text-white">
              <Store size={20} />
            </span>
            <span className="font-extrabold text-lg text-[#17221C] tracking-tight">
              Puestito<span className="text-[#168653]"> Mercados</span>
            </span>
          </Link>

          <form action="/mercados" method="get" className="flex-1 max-w-xl mx-auto">
            <div className="relative flex-1 max-w-xl mx-auto">
              <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#68756D]" />
              <input
                type="search"
                name="q"
                aria-label="Buscar mercados, puestos o productos"
                placeholder="Busca mercados, puestos o productos…"
                className="w-full rounded-full border border-[#E4E9E6] bg-[#F7F9F7] pl-10 pr-4 py-2.5 text-sm text-[#17221C] placeholder:text-[#68756D]/70 focus:outline-none focus:ring-2 focus:ring-[#168653]/30 focus:border-[#168653] focus:bg-white transition-[background-color,border-color,box-shadow]"
              />
            </div>
          </form>

          <nav className="flex items-center gap-1 shrink-0">
            <Link
              href="/mercados"
              className="hidden md:inline-flex px-3 py-2 text-sm font-medium text-[#17221C] hover:text-[#168653]"
            >
              Explorar
            </Link>
            <Link
              href="/puesto/login"
              className="inline-flex items-center gap-1.5 rounded-full bg-[#168653] px-4 py-2 text-sm font-semibold text-white hover:bg-[#105C3B] transition"
            >
              <UserRound size={16} />
              <span className="hidden sm:inline">Soy vendedor</span>
              <span className="sm:hidden">Vender</span>
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="bg-[#105C3B] text-white/80 mt-12">
        <div className="max-w-6xl mx-auto px-4 py-10 grid gap-8 sm:grid-cols-3 text-sm">
          <div>
            <p className="font-bold text-white text-base mb-2">Puestito</p>
            <p className="leading-relaxed">
              La plataforma que digitaliza el comercio popular de México: tianguis,
              mercados y vendedores ambulantes.
            </p>
          </div>
          <div>
            <p className="font-semibold text-white mb-2">Compradores</p>
            <ul className="space-y-1.5">
              <li><Link href="/mercados" className="hover:text-white">Explorar mercados</Link></li>
              <li><Link href="/mercados" className="hover:text-white">Pedidos para recoger</Link></li>
            </ul>
          </div>
          <div>
            <p className="font-semibold text-white mb-2">Vendedores</p>
            <ul className="space-y-1.5">
              <li><Link href="/puesto/login" className="hover:text-white">Panel de vendedor</Link></li>
              <li><Link href="/puesto/registro" className="hover:text-white">Registrar mi puesto</Link></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-white/10">
          <div className="max-w-6xl mx-auto px-4 py-4 text-xs text-white/60 flex flex-col sm:flex-row justify-between gap-2">
            <span>© {new Date().getFullYear()} Puestito. Todos los derechos reservados.</span>
            <span>Pagos con CoDi procesados por PEY · Sin comisiones por transacción</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
