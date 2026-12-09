"use client";

import { ReactNode, useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import Link from "next/link";
import clsx from "clsx";
import {
  LayoutDashboard, Store, ShoppingCart, Package, Boxes,
  Wallet, QrCode, BarChart3, Settings, LogOut, Menu, X, ClipboardList, UserRound,
} from "lucide-react";
import { signOut } from "next-auth/react";

interface NavItem { href: string; label: string; icon: ReactNode }

const MERCHANT_NAV: NavItem[] = [
  { href: "/puesto", label: "Inicio", icon: <LayoutDashboard size={20} /> },
  { href: "/puesto/cobrar", label: "Cobrar", icon: <ShoppingCart size={20} /> },
  { href: "/puesto/ventas", label: "Ventas", icon: <ReceiptIcon /> },
  { href: "/puesto/pedidos", label: "Pedidos", icon: <ClipboardList size={20} /> },
  { href: "/puesto/clientes", label: "Clientes", icon: <UserRound size={20} /> },
  { href: "/puesto/productos", label: "Productos", icon: <Package size={20} /> },
  { href: "/puesto/inventario", label: "Inventario", icon: <Boxes size={20} /> },
  { href: "/puesto/caja", label: "Caja", icon: <Wallet size={20} /> },
  { href: "/puesto/qr", label: "QR CoDi", icon: <QrCode size={20} /> },
  { href: "/puesto/ajustes", label: "Ajustes", icon: <Settings size={20} /> },
];

const ADMIN_NAV: NavItem[] = [
  { href: "/admin", label: "Panel", icon: <LayoutDashboard size={20} /> },
  { href: "/admin/mercados", label: "Mercados", icon: <Store size={20} /> },
  { href: "/admin/analytics", label: "Analítica", icon: <BarChart3 size={20} /> },
  { href: "/admin/reportes", label: "Reportes", icon: <ReceiptIcon /> },
];

function ReceiptIcon() {
  return <ShoppingCart size={20} />;
}

export function StaffShell({
  mode,
  children,
}: {
  mode: "merchant" | "admin";
  children: ReactNode;
}) {
  const { data: session, status } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const isStaff = !!session?.puestito?.userId;
  const isLoginPage = (pathname?.includes("/login") || pathname?.includes("/registro")) ?? false;

  useEffect(() => {
    if (status === "loading" || isLoginPage) return;
    if (!isStaff) {
      router.replace("/puesto/login");
    }
  }, [status, isStaff, router, isLoginPage]);

  if (isLoginPage) return <>{children}</>;

  if (status === "loading" || !isStaff) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FFF9ED]">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#159B67] border-t-transparent" />
      </div>
    );
  }

  const nav = mode === "merchant" ? MERCHANT_NAV : ADMIN_NAV;
  const home = mode === "merchant" ? "/puesto" : "/admin";

  const renderNav = () => (
    <nav className="flex flex-col gap-1">
      {nav.map((item) => {
        const active =
          item.href === home ? pathname === home : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setOpen(false)}
            className={clsx(
              "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition",
              active
                ? "bg-[#159B67] text-white"
                : "text-[#202923]/70 hover:bg-[#159B67]/10 hover:text-[#202923]",
            )}
          >
            {item.icon}
            {item.label}
          </Link>
        );
      })}
      <button
        onClick={() => signOut({ callbackUrl: "/puesto/login" })}
        className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-red-600 hover:bg-red-50"
      >
        <LogOut size={20} />
        Salir
      </button>
    </nav>
  );

  return (
    <div className="min-h-screen bg-[#FFF9ED] text-[#202923]">
      {/* Sidebar desktop */}
      <aside className="hidden md:flex fixed inset-y-0 left-0 w-60 flex-col border-r border-[#e7ded0] bg-white p-4 z-40">
        <Link href={home} className="flex items-center gap-2 px-2 py-3 mb-4">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#159B67] text-white font-bold">P</span>
          <span className="font-bold text-lg">Puestito</span>
        </Link>
        {renderNav()}
      </aside>

      {/* Topbar mobile */}
      <header className="md:hidden sticky top-0 z-40 flex items-center justify-between border-b border-[#e7ded0] bg-white px-4 py-3">
        <Link href={home} className="flex items-center gap-2 font-bold">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#159B67] text-white text-sm">P</span>
          Puestito
        </Link>
        <button onClick={() => setOpen(true)} aria-label="Menú">
          <Menu size={24} />
        </button>
      </header>

      {/* Drawer mobile */}
      {open && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-0 h-full w-72 bg-white p-4 shadow-xl">
            <div className="flex justify-end mb-2">
              <button onClick={() => setOpen(false)} aria-label="Cerrar"><X size={24} /></button>
            </div>
            {renderNav()}
          </div>
        </div>
      )}

      <main className={clsx("px-4 py-6 md:ml-60 md:px-8", mode === "merchant" && "pb-24")}>
        {children}
      </main>

      {/* Bottom nav merchant (mobile) */}
      {mode === "merchant" && (
        <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 grid grid-cols-5 border-t border-[#e7ded0] bg-white">
          {[
            { href: "/puesto", icon: <LayoutDashboard size={20} />, label: "Inicio" },
            { href: "/puesto/cobrar", icon: <ShoppingCart size={20} />, label: "Cobrar" },
            { href: "/puesto/pedidos", icon: <ClipboardList size={20} />, label: "Pedidos" },
            { href: "/puesto/caja", icon: <Wallet size={20} />, label: "Caja" },
            { href: "/puesto/ajustes", icon: <Settings size={20} />, label: "Ajustes" },
          ].map((item) => {
            const active = pathname === item.href || (item.href !== "/puesto" && pathname.startsWith(item.href));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={clsx(
                  "flex flex-col items-center gap-0.5 py-2 text-[10px] font-medium",
                  active ? "text-[#159B67]" : "text-stone-400",
                )}
              >
                {item.icon}
                {item.label}
              </Link>
            );
          })}
        </nav>
      )}
    </div>
  );
}
