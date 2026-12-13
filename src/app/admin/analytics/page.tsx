"use client";

import { useEffect, useState } from "react";
import { Card, PageHeader, Spinner, EmptyState, fmtMXN } from "@/components/puestito/ui";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import { readJson, networkFail } from "@/lib/fetch";

interface Analytics {
  totals: { revenue: string; salesCount: number; avgTicket: string };
  byDay: { day: string; total: string; count: number }[];
  byMethod: { method: string; total: string; count: number }[];
  topProducts: { name: string; quantity: string; total: string }[];
  byStall: { stallId: string; total: string; count: number }[];
}

export default function AnalyticsPage() {
  const [data, setData] = useState<Analytics | null>(null);
  const [days, setDays] = useState(30);

  useEffect(() => {
    const from = new Date(Date.now() - days * 86400_000).toISOString();
    fetch(`/api/v1/analytics?from=${from}`)
      .then(readJson, networkFail)
      .then((j) => j.ok && setData(j.data));
  }, [days]);

  if (!data) return <Spinner />;

  const chartData = data.byDay.map((d) => ({ ...d, total: Number(d.total) }));

  return (
    <div className="space-y-4">
      <PageHeader
        title="Analítica"
        subtitle="Ventas reales desde PostgreSQL"
        action={
          <select
            className="rounded-xl border border-[#E4D8C3] bg-white px-3 py-2 text-sm"
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
          >
            <option value={7}>7 días</option>
            <option value={30}>30 días</option>
            <option value={90}>90 días</option>
          </select>
        }
      />

      <div className="grid grid-cols-3 gap-3">
        <Card className="p-4"><p className="text-xs text-stone-500">Ingresos</p><p className="text-xl font-bold text-[#B75D29]">{fmtMXN(data.totals.revenue)}</p></Card>
        <Card className="p-4"><p className="text-xs text-stone-500">Operaciones</p><p className="text-xl font-bold">{data.totals.salesCount}</p></Card>
        <Card className="p-4"><p className="text-xs text-stone-500">Ticket promedio</p><p className="text-xl font-bold">{fmtMXN(data.totals.avgTicket)}</p></Card>
      </div>

      <Card className="p-4">
        <h2 className="font-bold mb-3">Ventas por día</h2>
        {chartData.length === 0 ? <EmptyState title="Sin datos" /> : (
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#eee" />
              <XAxis dataKey="day" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip formatter={((v: number) => fmtMXN(v)) as never} />
              <Bar dataKey="total" fill="#B75D29" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </Card>

      <div className="grid md:grid-cols-2 gap-4">
        <Card>
          <h2 className="font-bold px-5 py-4 border-b border-[#E4D8C3]">Métodos de pago</h2>
          <ul className="divide-y divide-[#EFE3C9]">
            {data.byMethod.map((m) => (
              <li key={m.method} className="flex justify-between px-5 py-3 text-sm">
                <span>{m.method === "CODI" ? "CoDi" : m.method === "CASH" ? "Efectivo" : m.method === "MIXED" ? "Mixto" : m.method}</span>
                <span className="font-semibold">{fmtMXN(m.total)} <span className="text-stone-400 font-normal">({m.count})</span></span>
              </li>
            ))}
            {data.byMethod.length === 0 && <li className="px-5 py-6 text-center text-stone-400 text-sm">Sin pagos confirmados</li>}
          </ul>
        </Card>

        <Card>
          <h2 className="font-bold px-5 py-4 border-b border-[#E4D8C3]">Productos más vendidos</h2>
          <ul className="divide-y divide-[#EFE3C9]">
            {data.topProducts.map((p, i) => (
              <li key={p.name} className="flex justify-between px-5 py-3 text-sm">
                <span>{i + 1}. {p.name}</span>
                <span className="font-semibold">{p.quantity} pzas · {fmtMXN(p.total)}</span>
              </li>
            ))}
            {data.topProducts.length === 0 && <li className="px-5 py-6 text-center text-stone-400 text-sm">Sin ventas</li>}
          </ul>
        </Card>
      </div>
    </div>
  );
}
