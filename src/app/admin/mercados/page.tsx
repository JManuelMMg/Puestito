"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Card, PageHeader, Btn, Spinner, inputCls, Field, Badge, EmptyState } from "@/components/puestito/ui";
import { apiFetch, readJson, networkFail } from "@/lib/fetch";

interface Org { id: string; name: string; slug: string }
interface Market {
  id: string; name: string; status: string; address: string | null;
  organization: { id: string; name: string }; _count: { stalls: number };
}

export default function MercadosPage() {
  const [orgs, setOrgs] = useState<Org[]>([]);
  const [markets, setMarkets] = useState<Market[]>([]);
  const [loading, setLoading] = useState(true);
  const [showOrg, setShowOrg] = useState(false);
  const [showMarket, setShowMarket] = useState(false);
  const [orgForm, setOrgForm] = useState({ name: "", slug: "" });
  const [marketForm, setMarketForm] = useState({ organizationId: "", name: "", address: "" });
  const [error, setError] = useState("");
  const router = useRouter();

  async function load() {
    const [o, m] = await Promise.all([
      apiFetch("/api/v1/organizations").then(readJson, networkFail),
      apiFetch("/api/v1/markets").then(readJson, networkFail),
    ]);
    if (o.ok) setOrgs(o.data.organizations);
    if (m.ok) setMarkets(m.data.markets);
    setLoading(false);
  }
  // eslint-disable-next-line react-hooks/set-state-in-effect -- carga inicial de datos
  useEffect(() => { load(); }, []);

  async function createOrg(e: React.FormEvent) {
    e.preventDefault(); setError("");
    const res = await apiFetch("/api/v1/organizations", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(orgForm),
    });
    const j = await res.json();
    if (!j.ok) { setError(j.error ?? "Error"); return; }
    setShowOrg(false); setOrgForm({ name: "", slug: "" }); load();
  }

  async function createMarket(e: React.FormEvent) {
    e.preventDefault(); setError("");
    const res = await apiFetch("/api/v1/markets", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...marketForm, address: marketForm.address || undefined }),
    });
    const j = await res.json();
    if (!j.ok) { setError(j.error ?? "Error"); return; }
    setShowMarket(false); setMarketForm({ organizationId: "", name: "", address: "" });
    // Recién creado: directo al plano para ubicarlo y delimitar sus puestos.
    router.push(`/admin/mercados/${j.data.market.id}?plano=1`);
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Mercados"
        subtitle="Administra organizaciones y mercados populares"
        action={
          <div className="flex gap-2">
            <Btn variant="ghost" onClick={() => setShowOrg(!showOrg)}>+ Organización</Btn>
            <Btn onClick={() => setShowMarket(!showMarket)}>+ Mercado</Btn>
          </div>
        }
      />

      {error && <p className="text-sm text-red-600">{error}</p>}

      {showOrg && (
        <Card className="p-4">
          <form onSubmit={createOrg} className="grid sm:grid-cols-3 gap-3">
            <Field label="Nombre"><input className={inputCls} value={orgForm.name} onChange={(e) => setOrgForm({ ...orgForm, name: e.target.value })} required /></Field>
            <Field label="Slug (url-safe)"><input className={inputCls} value={orgForm.slug} onChange={(e) => setOrgForm({ ...orgForm, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-") })} required /></Field>
            <div className="flex items-end"><Btn type="submit">Crear organización</Btn></div>
          </form>
        </Card>
      )}

      {showMarket && (
        <Card className="p-4">
          <form onSubmit={createMarket} className="grid sm:grid-cols-3 gap-3">
            <Field label="Organización">
              <select className={inputCls} value={marketForm.organizationId} onChange={(e) => setMarketForm({ ...marketForm, organizationId: e.target.value })} required>
                <option value="">Selecciona…</option>
                {orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
            </Field>
            <Field label="Nombre del mercado"><input className={inputCls} value={marketForm.name} onChange={(e) => setMarketForm({ ...marketForm, name: e.target.value })} required /></Field>
            <Field label="Dirección"><input className={inputCls} value={marketForm.address} onChange={(e) => setMarketForm({ ...marketForm, address: e.target.value })} /></Field>
            <div className="sm:col-span-3"><Btn type="submit">Crear mercado</Btn></div>
          </form>
        </Card>
      )}

      {loading ? <Spinner /> : markets.length === 0 ? (
        <EmptyState title="Sin mercados" hint="Crea una organización y luego un mercado." />
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {markets.map((m) => (
            <Link key={m.id} href={`/admin/mercados/${m.id}`}>
              <Card className="p-5 hover:shadow-md transition h-full">
                <div className="flex justify-between items-start">
                  <h3 className="font-bold">{m.name}</h3>
                  <Badge tone={m.status === "ACTIVE" ? "green" : "yellow"}>{m.status}</Badge>
                </div>
                <p className="text-xs text-stone-400 mt-1">{m.organization.name}</p>
                <p className="text-sm text-stone-500 mt-2 line-clamp-1">{m.address ?? "Sin dirección"}</p>
                <p className="text-xs text-stone-400 mt-3">{m._count.stalls} puestos</p>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
