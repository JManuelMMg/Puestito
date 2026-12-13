"use client";

import { useEffect, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Card, PageHeader, Btn, Spinner, inputCls, Field, Badge, EmptyState } from "@/components/puestito/ui";
import { Megaphone, Trash2, MapPin, Map as MapIcon } from "lucide-react";
import { apiFetch, readJson, networkFail } from "@/lib/fetch";
import MarketPlanEditor from "@/components/puestito/admin/plan/MarketPlanEditor";

interface Stall {
  id: string; number: string; name: string; status: string;
  zone: string | null; latitude: string | null; longitude: string | null; promotion: string | null;
  category: { name: string } | null;
  merchant: {
    user: { name: string; email: string } | null;
    /** Las cuentas viven en el comerciante, no en el puesto. */
    bankAccounts?: { codiStatus: string; clabeLast4: string; isDefault: boolean }[];
  } | null;
  _count: { products: number; sales: number };
}
interface Market { id: string; name: string; address: string | null; status: string; organization: { name: string } }
interface Announcement { id: string; title: string; body: string; createdAt: string }

const STALL_TONES: Record<string, "green" | "yellow" | "red" | "neutral" | "blue"> = {
  ACTIVE: "green", PENDING: "yellow", INACTIVE: "neutral", SUSPENDED: "red",
  BANK_VALIDATION_PENDING: "blue", BANK_VALIDATION_ERROR: "red",
};

export default function MercadoDetailPage() {
  const { id } = useParams<{ id: string }>();
  const search = useSearchParams();
  const [showPlan, setShowPlan] = useState(search.get("plano") === "1");
  const [market, setMarket] = useState<Market | null>(null);
  const [stalls, setStalls] = useState<Stall[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ number: "", name: "", merchantEmail: "" });
  const [error, setError] = useState("");
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [annForm, setAnnForm] = useState({ title: "", body: "" });
  const [showAnnForm, setShowAnnForm] = useState(false);
  const [editStall, setEditStall] = useState<string | null>(null);
  const [geoForm, setGeoForm] = useState({ zone: "", latitude: "", longitude: "", promotion: "" });
  const [geoBusy, setGeoBusy] = useState(false);

  async function load() {
    const [m, s] = await Promise.all([
      apiFetch(`/api/v1/markets/${id}`).then(readJson, networkFail),
      apiFetch(`/api/v1/markets/${id}/stalls`).then(readJson, networkFail),
    ]);
    if (m.ok) setMarket(m.data.market);
    if (s.ok) setStalls(s.data.stalls);
    const a = await apiFetch(`/api/v1/markets/${id}/announcements`).then(readJson, networkFail);
    if (a.ok) setAnnouncements(a.data.announcements);
    setLoading(false);
  }
  // eslint-disable-next-line react-hooks/set-state-in-effect -- carga inicial de datos
  useEffect(() => { load(); }, [id]);

  async function createStall(e: React.FormEvent) {
    e.preventDefault(); setError("");
    const res = await apiFetch(`/api/v1/markets/${id}/stalls`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ number: form.number, name: form.name, merchantEmail: form.merchantEmail || undefined }),
    });
    const j = await res.json();
    if (!j.ok) { setError(j.error ?? "Error"); return; }
    setShowForm(false); setForm({ number: "", name: "", merchantEmail: "" }); load();
  }

  function startEdit(s: Stall) {
    setEditStall(s.id);
    setGeoForm({
      zone: s.zone ?? "",
      latitude: s.latitude != null ? String(s.latitude) : "",
      longitude: s.longitude != null ? String(s.longitude) : "",
      promotion: s.promotion ?? "",
    });
  }

  async function saveGeo(stallId: string) {
    setGeoBusy(true);
    await apiFetch(`/api/v1/stalls/${stallId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        zone: geoForm.zone.trim() || null,
        latitude: geoForm.latitude.trim() ? Number(geoForm.latitude) : null,
        longitude: geoForm.longitude.trim() ? Number(geoForm.longitude) : null,
        promotion: geoForm.promotion.trim() || null,
      }),
    });
    setGeoBusy(false);
    setEditStall(null);
    load();
  }

  async function setStatus(stallId: string, status: string) {
    await apiFetch(`/api/v1/stalls/${stallId}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    load();
  }

  async function createAnnouncement(e: React.FormEvent) {
    e.preventDefault();
    const res = await apiFetch(`/api/v1/markets/${id}/announcements`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(annForm),
    });
    const j = await res.json();
    if (!j.ok) { setError(j.error ?? "Error"); return; }
    setAnnForm({ title: "", body: "" });
    setShowAnnForm(false);
    load();
  }

  async function deleteAnnouncement(annId: string) {
    await apiFetch(`/api/v1/announcements/${annId}`, { method: "DELETE" });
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

      {/* Plano: ubicar el mercado y delimitar cada puesto sobre el satélite */}
      <div className="flex justify-between items-center">
        <h2 className="font-bold flex items-center gap-2"><MapIcon size={18} className="text-[#B75D29]" /> Plano del mercado</h2>
        <Btn variant="ghost" onClick={() => setShowPlan((v) => !v)}>{showPlan ? "Cerrar plano" : "Abrir plano"}</Btn>
      </div>
      {search.get("contorno") === "pendiente" && (
        <p role="status" className="rounded-xl bg-[#FFF4E5] px-3 py-2 text-sm text-[#7A4B00]">
          El mercado se creó, pero su contorno no se pudo guardar. Dibújalo otra vez en el plano con «Contorno».
        </p>
      )}
      {showPlan ? (
        <MarketPlanEditor marketId={market.id} marketName={market.name} address={market.address} />
      ) : (
        <p className="text-sm text-stone-500 -mt-2">Marca dónde está el mercado, dibuja el contorno de la plaza y delimita cada puesto con sus medidas reales.</p>
      )}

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
        <Card className="divide-y divide-[#EFE3C9]">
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
                {(() => {
                  const accts = s.merchant?.bankAccounts ?? [];
                  const acct = accts.find((b) => b.isDefault) ?? accts[0];
                  return acct ? ` · CLABE ••••${acct.clabeLast4}` : " · Sin CLABE";
                })()}
              </div>
              <Badge tone={STALL_TONES[s.status] ?? "neutral"}>{s.status}</Badge>
              <Btn variant="ghost" className="!px-3 !py-1.5 text-xs" onClick={() => (editStall === s.id ? setEditStall(null) : startEdit(s))}>
                <MapPin size={12} className="inline -mt-0.5 mr-1" />{editStall === s.id ? "Cerrar" : "Ubicación"}
              </Btn>
              {s.status === "PENDING" && <Btn variant="ghost" className="!px-3 !py-1.5 text-xs" onClick={() => setStatus(s.id, "ACTIVE")}>Activar</Btn>}
              {s.status === "ACTIVE" && <Btn variant="ghost" className="!px-3 !py-1.5 text-xs" onClick={() => setStatus(s.id, "SUSPENDED")}>Suspender</Btn>}
              {editStall === s.id && (
                <div className="w-full rounded-xl bg-[#F7F0E4] border border-[#E4D8C3] p-3 mt-1">
                  <p className="text-xs font-bold text-[#302D24] mb-2">Ubicación en mapa, croquis y promoción</p>
                  <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <Field label="Zona / pasillo"><input className={inputCls} value={geoForm.zone} onChange={(e) => setGeoForm({ ...geoForm, zone: e.target.value })} placeholder="Ej. Pasillo A" /></Field>
                    <Field label="Latitud"><input className={inputCls} type="number" step="any" value={geoForm.latitude} onChange={(e) => setGeoForm({ ...geoForm, latitude: e.target.value })} placeholder="19.4326" /></Field>
                    <Field label="Longitud"><input className={inputCls} type="number" step="any" value={geoForm.longitude} onChange={(e) => setGeoForm({ ...geoForm, longitude: e.target.value })} placeholder="-99.1332" /></Field>
                    <Field label="Promoción"><input className={inputCls} value={geoForm.promotion} onChange={(e) => setGeoForm({ ...geoForm, promotion: e.target.value })} placeholder="Ej. 2x1 en aguacate" /></Field>
                  </div>
                  <p className="text-[11px] text-stone-400 mt-2">
                    Las coordenadas ubican el puesto en el mapa público (clic derecho en Google Maps → copiar coordenadas). Sin coordenadas aparece solo en el croquis.
                  </p>
                  <div className="mt-2 flex gap-2">
                    <Btn className="!py-1.5 text-xs" disabled={geoBusy} onClick={() => saveGeo(s.id)}>{geoBusy ? "Guardando…" : "Guardar"}</Btn>
                    <Btn variant="ghost" className="!py-1.5 text-xs" onClick={() => setEditStall(null)}>Cancelar</Btn>
                  </div>
                </div>
              )}
            </div>
          ))}
        </Card>
      )}

      {/* Avisos del mercado */}
      <div className="flex justify-between items-center">
        <h2 className="font-bold flex items-center gap-2"><Megaphone size={18} className="text-[#D99D48]" /> Avisos ({announcements.length})</h2>
        <Btn variant="ghost" onClick={() => setShowAnnForm(!showAnnForm)}>+ Publicar aviso</Btn>
      </div>

      {showAnnForm && (
        <Card className="p-4">
          <form onSubmit={createAnnouncement} className="grid sm:grid-cols-2 gap-3">
            <Field label="Título"><input className={inputCls} value={annForm.title} onChange={(e) => setAnnForm({ ...annForm, title: e.target.value })} required minLength={3} /></Field>
            <Field label="Mensaje"><input className={inputCls} value={annForm.body} onChange={(e) => setAnnForm({ ...annForm, body: e.target.value })} required minLength={3} /></Field>
            {error && <p className="sm:col-span-2 text-sm text-red-600">{error}</p>}
            <div className="sm:col-span-2"><Btn type="submit">Publicar</Btn></div>
          </form>
        </Card>
      )}

      {announcements.length > 0 && (
        <Card className="divide-y divide-[#EFE3C9]">
          {announcements.map((a) => (
            <div key={a.id} className="px-4 py-3 flex items-start gap-3">
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-sm">{a.title}</p>
                <p className="text-sm text-stone-500">{a.body}</p>
                <p className="text-xs text-stone-400 mt-0.5">
                  {new Date(a.createdAt).toLocaleString("es-MX", { timeZone: "America/Mexico_City" })}
                </p>
              </div>
              <button onClick={() => deleteAnnouncement(a.id)} className="p-2 text-stone-300 hover:text-red-500" aria-label="Eliminar aviso">
                <Trash2 size={16} />
              </button>
            </div>
          ))}
        </Card>
      )}

      <p className="text-xs text-stone-400">
        <Link href="/admin/mercados" className="text-[#B75D29]">← Volver a mercados</Link>
      </p>
    </div>
  );
}
