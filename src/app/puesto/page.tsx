"use client";

import { useEffect, useState } from "react";
import { Card, PageHeader, Spinner, fmtMXN, Badge } from "@/components/puestito/ui";
import Link from "next/link";
import DailySummary, { type DailySummaryData } from "@/components/puestito/daily-summary";
import { PAYMENT_CONFIRMED_EVENT } from "@/lib/payment-alert";
import { ShoppingCart, QrCode, Package, ClipboardList, ArrowRight, Zap } from "lucide-react";

interface DashboardData {
  stalls: { id: string; number: string; name: string; status: string }[];
  today: { total: string; count: number; codi: string; cash: string; mixed: string; card?: string } | null;
  yesterday: { total: string; count: number; sameTime?: string };
  hourly?: DailySummaryData["hourly"];
  topProduct?: DailySummaryData["topProduct"];
  openSession: { id: string; openingFloat: string } | null;
  recentSales: {
    id: string; number: string; total: string; status: string; createdAt: string;
    stall: { number: string };
    payments: { method: string; status: string }[];
  }[];
}

export default function MerchantDashboard() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [stallId, setStallId] = useState<string>("");
  const [error, setError] = useState("");

  async function load(sid?: string) {
    const res = await fetch(`/api/v1/dashboard${sid ? `?stallId=${sid}` : ""}`);
    const json = await res.json();
    if (json.ok) {
      setData(json.data);
      setError("");
      if (!sid && json.data.stalls.length === 1) setStallId(json.data.stalls[0].id);
    } else setError(json.error ?? "Error");
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- data fetching inicial + polling
    load(stallId || undefined);
    // Resumen en vivo: cada 30 s y en cuanto se confirma un pago.
    const t = setInterval(() => load(stallId || undefined), 30000);
    const onPaid = () => setTimeout(() => load(stallId || undefined), 1200);
    window.addEventListener(PAYMENT_CONFIRMED_EVENT, onPaid);
    return () => {
      clearInterval(t);
      window.removeEventListener(PAYMENT_CONFIRMED_EVENT, onPaid);
    };
  }, [stallId]);

  // El aviso de pago (voz, sonido, vibración y animación) lo hace PaymentConfirmation en el panel.

  if (error) return <p className="text-[#D94B4B]">{error}</p>;
  if (!data) return <Spinner />;

  const today = data.today;

  const quickActions = [
    { href: "/puesto/cobrar", label: "Cobrar", desc: "Venta rápida", icon: <ShoppingCart size={20} strokeWidth={1.8} />, primary: true },
    { href: "/puesto/qr", label: "QR CoDi", desc: "Cobro abierto", icon: <QrCode size={20} strokeWidth={1.8} /> },
    { href: "/puesto/pedidos", label: "Pedidos", desc: "Para recoger", icon: <ClipboardList size={20} strokeWidth={1.8} /> },
    { href: "/puesto/productos", label: "Productos", desc: "Tu catálogo", icon: <Package size={20} strokeWidth={1.8} /> },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mi puesto"
        subtitle={data.stalls.map((s) => `#${s.number} ${s.name}`).join(" · ") || "Sin puestos asignados"}
        action={
          data.stalls.length > 1 ? (
            <select
              aria-label="Seleccionar puesto"
              className="rounded-xl border border-[#E4D8C3] bg-white px-3 py-2 text-base text-[#302D24] focus:outline-none focus:ring-2 focus:ring-[#B75D29]/30"
              value={stallId}
              onChange={(e) => setStallId(e.target.value)}
            >
              {data.stalls.map((s) => (
                <option key={s.id} value={s.id}>Puesto {s.number}</option>
              ))}
            </select>
          ) : undefined
        }
      />

      {data.stalls.length === 0 && (
        <Card className="p-6 text-center text-[#3D392F]">
          Aún no tienes un puesto asignado. Pide a tu administrador de mercado que te vincule.
        </Card>
      )}

      {today && (
        <>
          <DailySummary
            today={today}
            yesterday={data.yesterday}
            hourly={data.hourly}
            topProduct={data.topProduct}
            cashOpen={!!data.openSession}
          />

          {/* Acción principal + accesos rápidos */}
          <div>
            <Link
              href="/puesto/cobrar"
              className="puestito-touch puestito-focus group flex items-center justify-between rounded-2xl bg-[#B75D29] px-5 py-4 text-white transition-[background-color,transform] duration-150 hover:bg-[#302D24] active:scale-[0.98]"
            >
              <span className="flex items-center gap-3">
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-white/15">
                  <ShoppingCart size={22} />
                </span>
                <span>
                  <span className="block text-lg font-bold tracking-tight">Cobrar</span>
                  <span className="block text-base text-white/75">Nueva venta · catálogo o monto rápido</span>
                </span>
              </span>
              <ArrowRight size={20} className="transition-transform duration-150 group-hover:translate-x-1" />
            </Link>

            <Link
              href="/puesto/cobrar-rapido"
              aria-label="Solo cobrar: teclado grande y QR CoDi, sin distracciones"
              className="puestito-touch puestito-focus mt-3 flex items-center justify-between rounded-2xl border-2 border-[#302D24] bg-white px-5 py-4 text-[#302D24] transition-[background-color,color,transform] duration-150 hover:bg-[#302D24] hover:text-white active:scale-[0.98]"
            >
              <span className="flex items-center gap-3">
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-[#D99D48]/25">
                  <Zap size={22} aria-hidden />
                </span>
                <span>
                  <span className="block text-lg font-bold tracking-tight">Solo cobrar</span>
                  <span className="block text-base opacity-70">Teclado grande y QR CoDi · Ctrl+Shift+C</span>
                </span>
              </span>
              <ArrowRight size={20} aria-hidden />
            </Link>

            <div className="mt-3 grid grid-cols-3 gap-3">
              {quickActions.slice(1).map((a) => (
                <Link
                  key={a.href}
                  href={a.href}
                  className="puestito-touch puestito-focus flex flex-col items-center gap-1.5 rounded-2xl border border-[#E4D8C3] bg-white px-2 py-3.5 text-center transition-[border-color,box-shadow] duration-150 hover:border-[#B75D29]/40 hover:shadow-sm"
                >
                  <span className="text-[#B75D29]">{a.icon}</span>
                  <span className="text-base font-semibold text-[#302D24]">{a.label}</span>
                </Link>
              ))}
            </div>
          </div>

          {/* Actividad reciente */}
          <Card>
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#EFE3C9]">
              <h2 className="font-bold text-[#302D24]">Actividad reciente</h2>
              <Link href="/puesto/ventas" className="text-base font-semibold text-[#B75D29] hover:underline flex items-center gap-1">
                Ver todo <ArrowRight size={12} />
              </Link>
            </div>
            <ul className="divide-y divide-[#EFE3C9]">
              {data.recentSales.length === 0 && (
                <li className="px-5 py-6 text-center text-base text-[#3D392F]">Sin ventas todavía hoy.</li>
              )}
              {data.recentSales.map((s) => (
                <li key={s.id} className="flex items-center justify-between px-5 py-3">
                  <div className="min-w-0">
                    <p className="text-base font-medium text-[#302D24] truncate">
                      {s.number} <span className="text-[#3D392F] font-normal">· puesto {s.stall.number}</span>
                    </p>
                    <p className="text-base text-[#3D392F]">
                      {new Date(s.createdAt).toLocaleString("es-MX", { hour: "2-digit", minute: "2-digit" })}
                    </p>
                  </div>
                  <div className="text-right shrink-0 ml-3">
                    <p className="font-bold text-[#302D24] tnum">{fmtMXN(s.total)}</p>
                    <Badge tone={s.status === "PAID" ? "green" : s.status === "PENDING_PAYMENT" ? "yellow" : "neutral"}>
                      {s.status === "PAID" ? "Pagada" : s.status === "PENDING_PAYMENT" ? "Pendiente" : s.status}
                    </Badge>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        </>
      )}
    </div>
  );
}
