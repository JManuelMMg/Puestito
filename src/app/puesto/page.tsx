"use client";

import { useEffect, useRef, useState } from "react";
import { Card, PageHeader, Stat, Spinner, fmtMXN, Badge } from "@/components/puestito/ui";
import Link from "next/link";
import { speak, phrases } from "@/modules/voice/client";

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

  if (error) return <p className="text-red-600">{error}</p>;
  if (!data) return <Spinner />;

  const today = data.today;
  const diff = today && data.yesterday.total !== "0"
    ? ((Number(today.total) - Number(data.yesterday.total)) / Number(data.yesterday.total)) * 100
    : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mi puesto"
        subtitle={data.stalls.map((s) => `#${s.number} ${s.name}`).join(" · ") || "Sin puestos asignados"}
        action={
          data.stalls.length > 1 ? (
            <select className="rounded-xl border border-[#e7ded0] bg-white px-3 py-2 text-sm" value={stallId} onChange={(e) => setStallId(e.target.value)}>
              {data.stalls.map((s) => (
                <option key={s.id} value={s.id}>Puesto {s.number}</option>
              ))}
            </select>
          ) : undefined
        }
      />

      {data.stalls.length === 0 && (
        <Card className="p-6 text-center text-stone-500">
          Aún no tienes un puesto asignado. Pide a tu administrador de mercado que te vincule.
        </Card>
      )}

      {today && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Stat label="Vendido hoy" value={fmtMXN(today.total)} accent />
            <Stat label="Por CoDi" value={fmtMXN(today.codi)} />
            <Stat label="En efectivo" value={fmtMXN(today.cash)} hint={today.mixed !== "0" ? `Mixto: ${fmtMXN(today.mixed)}` : undefined} />
            <Stat label="Operaciones" value={String(today.count)} hint={diff != null ? `${diff >= 0 ? "+" : ""}${diff.toFixed(0)}% vs ayer` : "vs ayer: $" + data.yesterday.total} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Link href="/puesto/cobrar" className="puestito-primary rounded-2xl p-5 text-white text-center">
              <p className="text-lg font-bold">Cobrar</p>
              <p className="text-xs text-white/80 mt-1">Nueva venta POS</p>
            </Link>
            <Link href="/puesto/qr" className="rounded-2xl p-5 text-center border-2 border-[#159B67] text-[#159B67] bg-white">
              <p className="text-lg font-bold">QR CoDi</p>
              <p className="text-xs mt-1">Cobro directo de monto abierto</p>
            </Link>
          </div>

          <Card>
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#e7ded0]">
              <h2 className="font-bold">Actividad reciente</h2>
              {data.openSession ? <Badge tone="green">Caja abierta</Badge> : <Badge tone="yellow">Caja cerrada</Badge>}
            </div>
            <ul className="divide-y divide-[#f0e9dc]">
              {data.recentSales.length === 0 && (
                <li className="px-5 py-6 text-center text-sm text-stone-400">Sin ventas todavía hoy.</li>
              )}
              {data.recentSales.map((s) => (
                <li key={s.id} className="flex items-center justify-between px-5 py-3">
                  <div>
                    <p className="text-sm font-medium">{s.number} <span className="text-stone-400">· puesto {s.stall.number}</span></p>
                    <p className="text-xs text-stone-400">{new Date(s.createdAt).toLocaleString("es-MX")}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold">{fmtMXN(s.total)}</p>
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
