"use client";

import { useEffect, useRef, useState } from "react";
import { Card, PageHeader, Spinner, fmtMXN, Badge } from "@/components/puestito/ui";
import Link from "next/link";
import { speak, phrases } from "@/modules/voice/client";
import { ShoppingCart, QrCode, Package, ClipboardList, ArrowRight, TrendingUp, TrendingDown } from "lucide-react";

interface DashboardData {
  stalls: { id: string; number: string; name: string; status: string }[];
  today: { total: string; count: number; codi: string; cash: string; mixed: string } | null;
  yesterday: { total: string; count: number };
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
  const lastNotified = useRef<string | null>(null);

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
    const t = setInterval(() => load(stallId || undefined), 15000); // polling p/ notificaciones
    return () => clearInterval(t);
  }, [stallId]);

  // Anuncios de voz al detectar notificación de pago
  useEffect(() => {
    if (!data) return;
    fetch("/api/v1/notifications?unread=true")
      .then((r) => r.json())
      .then((j) => {
        if (!j.ok) return;
        for (const n of j.data.notifications) {
          if (n.id === lastNotified.current) continue;
          lastNotified.current = n.id;
          if (n.type === "payment.received") {
            const amount = (n.data as { amount?: number })?.amount;
            if (amount != null) speak(phrases.paymentReceived(amount));
          }
        }
      })
      .catch(() => {});
  }, [data]);

  if (error) return <p className="text-[#D94B4B]">{error}</p>;
  if (!data) return <Spinner />;

  const today = data.today;
  const diff = today && data.yesterday.total !== "0"
    ? ((Number(today.total) - Number(data.yesterday.total)) / Number(data.yesterday.total)) * 100
    : null;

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
              className="rounded-xl border border-[#E4E9E6] bg-white px-3 py-2 text-sm text-[#17221C] focus:outline-none focus:ring-2 focus:ring-[#168653]/30"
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
        <Card className="p-6 text-center text-[#68756D]">
          Aún no tienes un puesto asignado. Pide a tu administrador de mercado que te vincule.
        </Card>
      )}

      {today && (
        <>
          {/* Hero: vendido hoy */}
          <Card className="relative overflow-hidden bg-[#105C3B] border-transparent text-white">
            <div
              className="absolute -right-10 -top-16 h-48 w-48 rounded-full bg-[#168653]/40 blur-2xl"
              aria-hidden="true"
            />
            <div className="relative p-5 sm:p-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-[13px] font-medium text-white/70">Vendido hoy</p>
                  <p className="text-4xl sm:text-5xl font-extrabold tracking-tight tnum mt-1">
                    {fmtMXN(today.total)}
                  </p>
                  <p className="text-xs text-white/60 mt-2 flex items-center gap-1.5">
                    {diff != null && diff >= 0 ? (
                      <TrendingUp size={13} className="text-[#F2B544]" />
                    ) : diff != null ? (
                      <TrendingDown size={13} className="text-white/50" />
                    ) : null}
                    {diff != null
                      ? `${diff >= 0 ? "+" : ""}${diff.toFixed(0)}% vs ayer (${fmtMXN(data.yesterday.total)})`
                      : `Ayer: ${fmtMXN(data.yesterday.total)}`}
                  </p>
                </div>
                <Badge tone={data.openSession ? "green" : "yellow"}>
                  {data.openSession ? "Caja abierta" : "Caja cerrada"}
                </Badge>
              </div>

              <div className="mt-5 grid grid-cols-3 gap-2 text-center">
                {[
                  { label: "CoDi", value: today.codi },
                  { label: "Efectivo", value: today.cash },
                  { label: "Operaciones", value: String(today.count) },
                ].map((m) => (
                  <div key={m.label} className="rounded-xl bg-white/10 px-2 py-2.5">
                    <p className="text-sm font-bold tnum">{m.label === "Operaciones" ? m.value : fmtMXN(m.value)}</p>
                    <p className="text-[10px] font-medium text-white/60 uppercase tracking-wide">{m.label}</p>
                  </div>
                ))}
              </div>
            </div>
          </Card>

          {/* Acción principal + accesos rápidos */}
          <div>
            <Link
              href="/puesto/cobrar"
              className="puestito-touch puestito-focus group flex items-center justify-between rounded-2xl bg-[#168653] px-5 py-4 text-white shadow-[0_6px_20px_rgba(22,134,83,0.35)] transition-[transform,background-color] duration-150 hover:bg-[#105C3B] active:scale-[0.98]"
            >
              <span className="flex items-center gap-3">
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-white/15">
                  <ShoppingCart size={22} />
                </span>
                <span>
                  <span className="block text-lg font-extrabold tracking-tight">Cobrar</span>
                  <span className="block text-xs text-white/75">Nueva venta · catálogo o monto rápido</span>
                </span>
              </span>
              <ArrowRight size={20} className="transition-transform duration-150 group-hover:translate-x-1" />
            </Link>

            <div className="mt-3 grid grid-cols-3 gap-3">
              {quickActions.slice(1).map((a) => (
                <Link
                  key={a.href}
                  href={a.href}
                  className="puestito-touch puestito-focus flex flex-col items-center gap-1.5 rounded-2xl border border-[#E4E9E6] bg-white px-2 py-3.5 text-center transition-[border-color,box-shadow] duration-150 hover:border-[#168653]/40 hover:shadow-sm"
                >
                  <span className="text-[#168653]">{a.icon}</span>
                  <span className="text-xs font-semibold text-[#17221C]">{a.label}</span>
                </Link>
              ))}
            </div>
          </div>

          {/* Actividad reciente */}
          <Card>
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#EDF1EE]">
              <h2 className="font-bold text-[#17221C]">Actividad reciente</h2>
              <Link href="/puesto/ventas" className="text-xs font-semibold text-[#168653] hover:underline flex items-center gap-1">
                Ver todo <ArrowRight size={12} />
              </Link>
            </div>
            <ul className="divide-y divide-[#EDF1EE]">
              {data.recentSales.length === 0 && (
                <li className="px-5 py-6 text-center text-sm text-[#68756D]">Sin ventas todavía hoy.</li>
              )}
              {data.recentSales.map((s) => (
                <li key={s.id} className="flex items-center justify-between px-5 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#17221C] truncate">
                      {s.number} <span className="text-[#68756D] font-normal">· puesto {s.stall.number}</span>
                    </p>
                    <p className="text-xs text-[#68756D]">
                      {new Date(s.createdAt).toLocaleString("es-MX", { hour: "2-digit", minute: "2-digit" })}
                    </p>
                  </div>
                  <div className="text-right shrink-0 ml-3">
                    <p className="font-bold text-[#17221C] tnum">{fmtMXN(s.total)}</p>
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
