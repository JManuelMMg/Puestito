"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Card, PageHeader, Btn, Spinner, inputCls, Field, Badge, EmptyState } from "@/components/puestito/ui";

interface Stall {
  id: string; number: string; name: string; status: string;
  category: { name: string } | null;
  merchant: { user: { name: string; email: string } | null } | null;
  bankAccounts: { codiStatus: string; clabeLast4: string }[];
  _count: { products: number; sales: number };
}
interface Market { id: string; name: string; address: string | null; status: string; organization: { name: string } }

const STALL_TONES: Record<string, "green" | "yellow" | "red" | "neutral" | "blue"> = {
  ACTIVE: "green", PENDING: "yellow", INACTIVE: "neutral", SUSPENDED: "red",
  BANK_VALIDATION_PENDING: "blue", BANK_VALIDATION_ERROR: "red",
};

export default function MercadoDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [market, setMarket] = useState<Market | null>(null);
  const [stalls, setStalls] = useState<Stall[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ number: "", name: "", merchantEmail: "" });
  const [error, setError] = useState("");

  async function load() {
    const [m, s] = await Promise.all([
      fetch(`/api/v1/markets/${id}`).then((r) => r.json()),
      fetch(`/api/v1/markets/${id}/stalls`).then((r) => r.json()),
    ]);
    if (m.ok) setMarket(m.data.market);
    if (s.ok) setStalls(s.data.stalls);
    setLoading(false);
  }
  // eslint-disable-next-line react-hooks/set-state-in-effect -- carga inicial de datos
  useEffect(() => { load(); }, [id]);

  async function createStall(e: React.FormEvent) {
    e.preventDefault(); setError("");
    const res = await fetch(`/api/v1/markets/${id}/stalls`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ number: form.number, name: form.name, merchantEmail: form.merchantEmail || undefined }),
    });
    const j = await res.json();
    if (!j.ok) { setError(j.error ?? "Error"); return; }
    setShowForm(false); setForm({ number: "", name: "", merchantEmail: "" }); load();
  }

  async function setStatus(stallId: string, status: string) {
    await fetch(`/api/v1/stalls/${stallId}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    load();
  }

  if (loading) return <Spinner />;
  if (!market) return <EmptyState title="Mercado no encontrado" />;

  return (
    <div className="space-y-4">
      <PageHeader
        title={market.name}
        subtitle={`${market.organization.name} · ${market.address ?? "Sin dirección"}`}
        action={<Badge tone={market.status === "ACTIVE" ? "green" : "yellow"}>{market.status}</Badge>}
      />

      <div className="flex justify-between items-center">
        <h2 className="font-bold">Puestos ({stalls.length})</h2>
        <Btn onClick={() => setShowForm(!showForm)}>+ Registrar puesto</Btn>
      </div>

      {showForm && (
        <Card className="p-4">
          <form onSubmit={createStall} className="grid sm:grid-cols-3 gap-3">
            <Field label="Número de puesto"><input className={inputCls} value={form.number} onChange={(e) => setForm({ ...form, number: e.target.value })} required /></Field>
            <Field label="Nombre comercial"><input className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></Field>
            <Field label="Email del comerciante (opcional)"><input className={inputCls} type="email" value={form.merchantEmail} onChange={(e) => setForm({ ...form, merchantEmail: e.target.value })} /></Field>
            {error && <p className="sm:col-span-3 text-sm text-red-600">{error}</p>}
            <div className="sm:col-span-3"><Btn type="submit">Crear puesto</Btn></div>
          </form>
        </Card>
      )}

      {stalls.length === 0 ? <EmptyState title="Sin puestos" /> : (
        <Card className="divide-y divide-[#f0e9dc]">
          {stalls.map((s) => (
            <div key={s.id} className="px-4 py-3 flex flex-wrap items-center gap-3">
              <div className="flex-1 min-w-40">
                <p className="font-semibold text-sm">#{s.number} · {s.name}</p>
                <p className="text-xs text-stone-400">
                  {s.merchant?.user ? `${s.merchant.user.name} (${s.merchant.user.email})` : "Sin comerciante asignado"}
                  {s.category && ` · ${s.category.name}`}
                </p>
              </div>
              <div className="text-xs text-stone-400">
                {s._count.products} productos · {s._count.sales} ventas
                {s.bankAccounts[0] && ` · CLABE ••••${s.bankAccounts[0].clabeLast4}`}
              </div>
              <Badge tone={STALL_TONES[s.status] ?? "neutral"}>{s.status}</Badge>
              {s.status === "PENDING" && <Btn variant="ghost" className="!px-3 !py-1.5 text-xs" onClick={() => setStatus(s.id, "ACTIVE")}>Activar</Btn>}
              {s.status === "ACTIVE" && <Btn variant="ghost" className="!px-3 !py-1.5 text-xs" onClick={() => setStatus(s.id, "SUSPENDED")}>Suspender</Btn>}
            </div>
          ))}
        </Card>
      )}

      <p className="text-xs text-stone-400">
        <Link href="/admin/mercados" className="text-[#159B67]">← Volver a mercados</Link>
      </p>
    </div>
  );
}
