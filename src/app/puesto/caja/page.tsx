"use client";

import { useEffect, useState } from "react";
import { Card, PageHeader, Btn, fmtMXN, inputCls, Field } from "@/components/puestito/ui";
import { apiFetch } from "@/lib/fetch";

interface Session {
  id: string; status: string; openedAt: string; openingFloat: string;
  closedAt: string | null; expectedCash: string | null; countedCash: string | null; difference: string | null;
  closing: {
    cashSales: string; codiSales: string; mixedSales: string; refunds: string; expenses: string;
    expectedCash: string; countedCash: string; difference: string; report: { operations?: number } | null;
  } | null;
  movements: { id: string; type: string; amount: string; method: string; description: string | null; createdAt: string }[];
}

export default function CajaPage() {
  const [stallId, setStallId] = useState("");
  const [stalls, setStalls] = useState<{ id: string; number: string; name: string }[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [float, setFloat] = useState("0");
  const [counted, setCounted] = useState("");
  const [notes, setNotes] = useState("");
  const [move, setMove] = useState({ type: "CASH_IN", amount: "", description: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function load(sid?: string) {
    const res = await apiFetch(`/api/v1/cash/sessions${sid ? `?stallId=${sid}` : ""}`);
    const j = await res.json();
    if (j.ok) setSessions(j.data.sessions);
  }

  useEffect(() => {
    apiFetch("/api/v1/dashboard").then((r) => r.json()).then((j) => {
      if (j.ok) {
        setStalls(j.data.stalls);
        if (j.data.stalls.length === 1) { setStallId(j.data.stalls[0].id); load(j.data.stalls[0].id); }
        else load();
      }
    });
  }, []);

  const openSession = sessions.find((s) => s.status === "OPEN");

  async function open() {
    if (!stallId) return;
    setBusy(true); setError("");
    const res = await apiFetch("/api/v1/cash/sessions", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stallId, openingFloat: Number(float || 0) }),
    });
    const j = await res.json();
    setBusy(false);
    if (!j.ok) setError(j.error ?? "Error"); else load(stallId);
  }

  async function close() {
    if (!openSession) return;
    setBusy(true); setError("");
    const res = await apiFetch(`/api/v1/cash/sessions/${openSession.id}/close`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ countedCash: Number(counted || 0), closingNotes: notes || undefined }),
    });
    const j = await res.json();
    setBusy(false);
    if (!j.ok) setError(j.error ?? "Error"); else { setCounted(""); setNotes(""); load(stallId); }
  }

  async function addMove() {
    if (!openSession || !move.amount) return;
    const res = await apiFetch("/api/v1/cash/movements", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cashSessionId: openSession.id, type: move.type, amount: Number(move.amount), description: move.description || undefined }),
    });
    const j = await res.json();
    if (j.ok) { setMove({ type: "CASH_IN", amount: "", description: "" }); load(stallId); }
    else alert(j.error ?? "Error");
  }

  const closing = openSession?.closing ?? sessions.find((s) => s.closing)?.closing;

  return (
    <div className="space-y-4 max-w-3xl">
      <PageHeader title="Caja" subtitle="Apertura, movimientos y corte de caja" />

      {stalls.length > 1 && (
        <select className={inputCls} value={stallId} onChange={(e) => { setStallId(e.target.value); load(e.target.value); }}>
          {stalls.map((s) => <option key={s.id} value={s.id}>Puesto {s.number}</option>)}
        </select>
      )}
      {error && <p className="text-base text-red-600">{error}</p>}

      {!openSession ? (
        <Card className="p-5 space-y-3">
          <h2 className="font-bold">Abrir caja</h2>
          <Field label="Fondo inicial (efectivo)">
            <input className={inputCls} type="number" min="0" step="0.01" value={float} onChange={(e) => setFloat(e.target.value)} />
          </Field>
          <Btn onClick={open} disabled={busy || !stallId}>{busy ? "Abriendo…" : "Abrir caja"}</Btn>
        </Card>
      ) : (
        <>
          <Card className="p-5 space-y-3">
            <div className="flex justify-between items-center">
              <h2 className="font-bold">Sesión abierta</h2>
              <span className="text-base text-[#3D392F]">Desde {new Date(openSession.openedAt).toLocaleTimeString("es-MX")}</span>
            </div>
            <p className="text-base text-[#3D392F]">Fondo inicial: <b>{fmtMXN(openSession.openingFloat)}</b></p>

            <div className="grid grid-cols-2 gap-2">
              <select className={inputCls} value={move.type} onChange={(e) => setMove({ ...move, type: e.target.value })}>
                <option value="CASH_IN">Entrada</option>
                <option value="CASH_OUT">Salida / retiro</option>
                <option value="ADJUSTMENT">Ajuste</option>
              </select>
              <input className={inputCls} type="number" min="0" step="0.01" placeholder="Monto" value={move.amount} onChange={(e) => setMove({ ...move, amount: e.target.value })} />
              <input className={`${inputCls} col-span-2`} placeholder="Descripción" value={move.description} onChange={(e) => setMove({ ...move, description: e.target.value })} />
              <Btn variant="ghost" className="col-span-2" onClick={addMove}>Registrar movimiento</Btn>
            </div>
          </Card>

          <Card className="p-5 space-y-3">
            <h2 className="font-bold">Cerrar caja (corte)</h2>
            <Field label="Efectivo contado">
              <input className={inputCls} type="number" min="0" step="0.01" value={counted} onChange={(e) => setCounted(e.target.value)} />
            </Field>
            <Field label="Notas (opcional)">
              <input className={inputCls} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </Field>
            <Btn variant="accent" onClick={close} disabled={busy || counted === ""}>{busy ? "Cerrando…" : "Realizar corte"}</Btn>
          </Card>
        </>
      )}

      {closing && (
        <Card className="p-5">
          <h2 className="font-bold mb-3">Último corte</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-base">
            <div><p className="text-[#3D392F] text-base">Ventas efectivo</p><p className="font-bold">{fmtMXN(closing.cashSales)}</p></div>
            <div><p className="text-[#3D392F] text-base">Ventas CoDi</p><p className="font-bold">{fmtMXN(closing.codiSales)}</p></div>
            <div><p className="text-[#3D392F] text-base">Mixtas</p><p className="font-bold">{fmtMXN(closing.mixedSales)}</p></div>
            <div><p className="text-[#3D392F] text-base">Reembolsos</p><p className="font-bold">{fmtMXN(closing.refunds)}</p></div>
            <div><p className="text-[#3D392F] text-base">Gastos</p><p className="font-bold">{fmtMXN(closing.expenses)}</p></div>
            <div><p className="text-[#3D392F] text-base">Diferencia</p><p className={`font-bold ${Number(closing.difference) === 0 ? "text-emerald-600" : "text-red-600"}`}>{fmtMXN(closing.difference)}</p></div>
          </div>
        </Card>
      )}

      {sessions.filter((s) => s.status === "CLOSED").length > 0 && (
        <Card>
          <h2 className="font-bold px-5 py-4 border-b border-[#E4D8C3]">Historial de cortes</h2>
          <ul className="divide-y divide-[#EFE3C9]">
            {sessions.filter((s) => s.status === "CLOSED").slice(0, 10).map((s) => (
              <li key={s.id} className="px-5 py-3 flex justify-between text-base">
                <span>{new Date(s.openedAt).toLocaleDateString("es-MX")} → {s.closedAt ? new Date(s.closedAt).toLocaleDateString("es-MX") : ""}</span>
                <span className="font-semibold">{s.closing ? fmtMXN(s.closing.expectedCash) : "—"} esperado</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
