import Link from "next/link";
import { UserRound, Search, Home, ShoppingBag } from "lucide-react";
import { ChatWidget } from "@/components/puestito/chat/ChatWidget";

/**
 * Shell único del comprador: la misma barra superior, navegación y footer
 * para /mercados y para las páginas del storefront (/cart, /checkout,
 * /cuenta, /productos…). Así el cliente vive una sola experiencia sin
 * importar por dónde entre.
 */
export default function StoreShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[#F7F0E4] flex flex-col">
      {/* Top bar de marca */}
      <div className="bg-[#302D24] text-white/90 text-xs">
        <div className="max-w-6xl mx-auto px-4 py-1.5 flex items-center justify-between">
          <span>El poder de tu negocio, en la palma de tu mano</span>
          <span className="hidden sm:inline">Mercados populares de México</span>
        </div>
      </div>

      <header className="bg-white/95 backdrop-blur-md border-b border-[#E4D8C3] sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center gap-3">
          <Link href="/mercados" className="flex items-center gap-2 shrink-0">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#B75D29] text-white font-extrabold text-sm">
              P
            </span>
            <span className="font-bold text-lg text-[#302D24] tracking-tight hidden xs:inline sm:inline">
              Puestito
            </span>
          </Link>

          <form action="/mercados/buscar" method="get" className="flex-1 max-w-xl">
            <div className="relative">
              <Search size={17} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#6E675A]" />
              <input
                type="search"
                name="q"
                aria-label="Buscar productos en los puestos"
                placeholder="¿Qué se te antoja hoy? Busca productos…"
                className="w-full rounded-full border border-[#E4D8C3] bg-[#F3E9D7] pl-11 pr-4 py-2.5 text-sm text-[#302D24] placeholder:text-[#6E675A]/70 focus:outline-none focus:ring-2 focus:ring-[#B75D29]/30 focus:border-[#B75D29] focus:bg-white transition-[background-color,border-color,box-shadow]"
              />
            </div>
          </form>

          <nav className="flex items-center gap-1 shrink-0">
            <Link
              href="/mercados/buscar"
              className="hidden md:inline-flex px-3 py-2 text-sm font-medium text-[#302D24] hover:text-[#B75D29]"
            >
              Buscar
            </Link>
            <Link
              href="/cart"
              aria-label="Mi pedido"
              className="inline-flex items-center justify-center h-10 w-10 rounded-full text-[#302D24] hover:bg-[#F3E9D7] hover:text-[#B75D29] transition"
            >
              <ShoppingBag size={20} />
            </Link>
            <Link
              href="/cuenta"
              className="hidden sm:inline-flex px-3 py-2 text-sm font-medium text-[#302D24] hover:text-[#B75D29]"
            >
              Mi cuenta
            </Link>
            <Link
              href="/puesto/login"
              className="inline-flex items-center gap-1.5 rounded-full bg-[#B75D29] px-4 py-2 text-sm font-semibold text-white hover:bg-[#302D24] transition"
            >
              <UserRound size={16} />
              <span className="hidden sm:inline">Soy vendedor</span>
              <span className="sm:hidden">Vender</span>
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1 pb-20 md:pb-0">{children}</main>

      <ChatWidget context="storefront" />

      {/* Bottom nav móvil estilo app de compras */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur border-t border-[#E4D8C3]" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
        <div className="grid grid-cols-4 h-16">
          <Link href="/mercados" className="flex flex-col items-center justify-center gap-0.5 text-[#B75D29]">
            <Home size={21} />
            <span className="text-[10px] font-semibold">Inicio</span>
          </Link>
          <Link href="/mercados/buscar" className="flex flex-col items-center justify-center gap-0.5 text-[#6E675A]">
            <Search size={21} />
            <span className="text-[10px] font-semibold">Buscar</span>
          </Link>
          <Link href="/cart" className="flex flex-col items-center justify-center gap-0.5 text-[#6E675A]">
            <ShoppingBag size={21} />
            <span className="text-[10px] font-semibold">Pedido</span>
          </Link>
          <Link href="/puesto/login" className="flex flex-col items-center justify-center gap-0.5 text-[#6E675A]">
            <UserRound size={21} />
            <span className="text-[10px] font-semibold">Vender</span>
          </Link>
        </div>
      </nav>

      <footer className="bg-[#302D24] text-white/80 mt-12">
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
              <li><Link href="/mercados/buscar" className="hover:text-white">Buscar productos</Link></li>
              <li><Link href="/cart" className="hover:text-white">Mi pedido</Link></li>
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
