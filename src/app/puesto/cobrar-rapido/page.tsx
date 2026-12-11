"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { QRCode } from "react-qr-code";
import { ArrowLeft, Delete, ReceiptText, WifiOff, X } from "lucide-react";
import { apiFetch } from "@/lib/fetch";
import { fmtMXN } from "@/components/puestito/ui";
import { notifyPaymentConfirmed } from "@/lib/payment-alert";
import DigitalReceipt from "@/components/puestito/digital-receipt";

const QUICK = [20, 50, 100, 200, 500];
const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "del"] as const;
const MAX_AMOUNT = 50_000;

type Stall = { id: string; number: string; name: string };
type Step =
  | { kind: "amount" }
  | { kind: "creating" }
  | { kind: "qr"; saleId: string; saleNumber: string; amount: number; qrString: string | null };

/** "Solo cobrar": teclado grande + QR CoDi, sin menús ni distracciones. */
export default function CobrarRapidoPage() {
  const [stalls, setStalls] = useState<Stall[]>([]);
  const [stallId, setStallId] = useState("");
  const [input, setInput] = useState("");
  const [step, setStep] = useState<Step>({ kind: "amount" });
  const [error, setError] = useState("");
  const [online, setOnline] = useState(true);
  const [lastPaid, setLastPaid] = useState<{ saleId: string; amount: number } | null>(null);
  const [ticketOpen, setTicketOpen] = useState(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const amount = Number(input || "0");
  const valid = amount > 0 && amount <= MAX_AMOUNT;

  useEffect(() => {
    apiFetch("/api/v1/dashboard")
      .then((r) => r.json())
      .then((j) => {
        if (!j.ok) return;
        setStalls(j.data.stalls);
        if (j.data.stalls.length) setStallId(j.data.stalls[0].id);
      })
      .catch(() => setError("No se pudo cargar tu puesto. Revisa tu conexión."));
  }, []);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  const stopPolling = useCallback(() => {
    if (pollRef.current) clearInterval(pollRef.current);
    pollRef.current = null;
  }, []);
  useEffect(() => stopPolling, [stopPolling]);

  const press = useCallback((key: (typeof KEYS)[number]) => {
    setError("");
    setInput((cur) => {
      if (key === "del") return cur.slice(0, -1);
      if (key === ".") return cur.includes(".") ? cur : (cur || "0") + ".";
      const [, dec] = cur.split(".");
      if (dec != null && dec.length >= 2) return cur; // máximo centavos
      const next = cur === "0" ? key : cur + key;
      return Number(next) > MAX_AMOUNT ? cur : next;
    });
  }, []);

  // Teclado físico (computadora o lector): números, punto, borrar y Enter.
  const chargeRef = useRef<() => void>(() => {});
  useEffect(() => {
    if (step.kind !== "amount") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^[0-9]$/.test(e.key)) press(e.key as (typeof KEYS)[number]);
      else if (e.key === "." || e.key === ",") press(".");
      else if (e.key === "Backspace") press("del");
      else if (e.key === "Enter") chargeRef.current();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [press, step.kind]);

  async function charge(value = amount) {
    if (!(value > 0 && value <= MAX_AMOUNT) || !stallId || step.kind !== "amount") return;
    setError("");
    setStep({ kind: "creating" });
    try {
      const saleRes = await apiFetch("/api/v1/sales", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          stallId,
          items: [{ name: "Venta rápida", quantity: 1, unitPrice: value }],
          paymentMethod: "CODI",
          idempotencyKey: crypto.randomUUID(),
        }),
      });
      const sale = await saleRes.json();
      if (!sale.ok) throw new Error(sale.error ?? "No se pudo registrar la venta");

      const qrRes = await apiFetch("/api/v1/codi/qr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stallId, saleId: sale.data.saleId, amount: value }),
      });
      const qr = await qrRes.json();
      if (!qr.ok) throw new Error(qr.error ?? "No se pudo generar el QR CoDi");

      const saleId: string = sale.data.saleId;
      setStep({ kind: "qr", saleId, saleNumber: sale.data.number, amount: value, qrString: qr.data.qr?.qrString ?? null });

      stopPolling();
      pollRef.current = setInterval(async () => {
        const s = await apiFetch(`/api/v1/codi/status?saleId=${saleId}`)
          .then((r) => r.json())
          .catch(() => null);
        if (s?.ok && s.data.isPaid) {
          stopPolling();
          notifyPaymentConfirmed({ amount: value, saleId, saleNumber: sale.data.number, method: "CODI" });
          setLastPaid({ saleId, amount: value });
          setInput("");
          setStep({ kind: "amount" });
        }
      }, 2500);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo cobrar. Intenta de nuevo.");
      setStep({ kind: "amount" });
    }
  }
  useEffect(() => {
    chargeRef.current = () => void charge();
  });

  function cancel() {
    stopPolling();
    setStep({ kind: "amount" });
  }

  const display = input ? (input.endsWith(".") ? `$${input}` : fmtMXN(amount)) : "$0";

  return (
    <div className="flex min-h-[100dvh] flex-col bg-white text-black">
      <header className="flex items-center justify-between gap-2 px-4 pt-3" style={{ paddingTop: "max(0.75rem, env(safe-area-inset-top))" }}>
        <Link
          href="/puesto"
          aria-label="Volver al panel"
          className="inline-flex items-center gap-1.5 rounded-full border border-black/15 px-3.5 py-2 text-sm font-semibold hover:bg-black/5 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#B75D29]/30"
        >
          <ArrowLeft size={16} aria-hidden /> Volver al panel
        </Link>
        {stalls.length > 1 ? (
          <select
            aria-label="Puesto que cobra"
            value={stallId}
            onChange={(e) => setStallId(e.target.value)}
            disabled={step.kind !== "amount"}
            className="rounded-full border border-black/15 bg-white px-3 py-2 text-sm font-semibold"
          >
            {stalls.map((s) => (
              <option key={s.id} value={s.id}>Puesto {s.number}</option>
            ))}
          </select>
        ) : (
          stalls[0] && <span className="text-sm font-semibold text-black/60">Puesto {stalls[0].number}</span>
        )}
      </header>

      {!online && (
        <p role="status" className="mx-4 mt-3 flex items-center gap-2 rounded-xl bg-black px-3 py-2 text-sm text-white">
          <WifiOff size={16} aria-hidden /> Sin conexión: el QR CoDi necesita internet.
        </p>
      )}

      {step.kind === "qr" ? (
        <main className="flex flex-1 flex-col items-center justify-center gap-5 px-5 pb-8 text-center">
          <p className="text-lg font-semibold text-black/70">Escanea con tu app del banco</p>
          <p className="font-display text-5xl font-extrabold tracking-[-0.04em] tabular-nums">{fmtMXN(step.amount)}</p>
          <div className="rounded-3xl border-2 border-black/10 bg-white p-4">
            {step.qrString ? (
              <QRCode value={step.qrString} size={240} aria-label={`QR CoDi por ${fmtMXN(step.amount)}`} />
            ) : (
              <div className="grid h-[240px] w-[240px] place-items-center">
                <div className="h-10 w-10 animate-spin rounded-full border-4 border-black/10 border-t-[#B75D29]" />
              </div>
            )}
          </div>
          <p className="flex items-center gap-2 text-sm text-black/60">
            <span className="pulso h-2.5 w-2.5 rounded-full bg-[#2F7D4F]" aria-hidden /> Esperando el pago · venta {step.saleNumber}
          </p>
          <button
            type="button"
            onClick={cancel}
            aria-label="Cancelar este cobro y volver al teclado"
            className="inline-flex items-center gap-2 rounded-full border border-black/15 px-5 py-3 text-base font-semibold hover:bg-black/5"
          >
            <X size={18} aria-hidden /> Cancelar
          </button>
        </main>
      ) : (
        <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 pb-4">
          <output
            aria-live="polite"
            aria-label="Monto a cobrar"
            className="font-display mt-4 block truncate text-center text-[clamp(3rem,16vw,5rem)] font-extrabold leading-none tracking-[-0.04em] tabular-nums"
          >
            {display}
          </output>

          <div className="mt-4 grid grid-cols-5 gap-2" role="group" aria-label="Montos rápidos">
            {QUICK.map((q) => (
              <button
                key={q}
                type="button"
                aria-label={`Cobrar ${q} pesos`}
                onClick={() => {
                  setInput(String(q));
                  void charge(q);
                }}
                disabled={!stallId || step.kind !== "amount"}
                className="rounded-2xl border-2 border-black/10 py-3 text-base font-bold tabular-nums transition active:scale-95 hover:border-[#B75D29] disabled:opacity-40"
              >
                ${q}
              </button>
            ))}
          </div>

          <div className="mt-3 grid flex-1 grid-cols-3 gap-2" role="group" aria-label="Teclado numérico">
            {KEYS.map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => press(k)}
                aria-label={k === "del" ? "Borrar último número" : k === "." ? "Punto decimal" : k}
                className="min-h-14 rounded-2xl bg-black/[0.04] text-3xl font-semibold tabular-nums transition active:scale-95 active:bg-black/10"
              >
                {k === "del" ? <Delete size={28} className="mx-auto" aria-hidden /> : k}
              </button>
            ))}
          </div>

          {lastPaid && (
            <button
              type="button"
              onClick={() => setTicketOpen(true)}
              aria-label={`Ver ticket del último cobro de ${fmtMXN(lastPaid.amount)}`}
              className="mt-3 inline-flex items-center justify-center gap-2 rounded-xl bg-[#E6F3EC] px-3 py-2 text-sm font-semibold text-[#1E7A4C]"
            >
              <ReceiptText size={16} aria-hidden /> Último cobro {fmtMXN(lastPaid.amount)} · Ver ticket
            </button>
          )}

          {error && (
            <p role="alert" className="mt-3 rounded-xl bg-[#FBEAEA] px-3 py-2 text-sm font-medium text-[#A12626]">
              {error}
            </p>
          )}

          <button
            type="button"
            onClick={() => void charge()}
            disabled={!valid || !stallId || step.kind !== "amount" || !online}
            aria-label={valid ? `Cobrar ${fmtMXN(amount)} con CoDi` : "Escribe un monto para cobrar"}
            className="mt-3 min-h-16 rounded-2xl bg-[#B75D29] text-xl font-bold text-white transition active:scale-[0.98] hover:bg-[#9A4A20] disabled:bg-black/15 disabled:text-black/40"
          >
            {step.kind === "creating" ? "Generando QR…" : valid ? `Cobrar ${fmtMXN(amount)}` : "Cobrar"}
          </button>
        </main>
      )}

      {ticketOpen && lastPaid && <DigitalReceipt saleId={lastPaid.saleId} onClose={() => setTicketOpen(false)} />}
    </div>
  );
}
