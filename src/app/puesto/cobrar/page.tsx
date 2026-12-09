"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { QRCode } from "react-qr-code";
import { Card, Btn, PageHeader, fmtMXN, inputCls, EmptyState } from "@/components/puestito/ui";
import { speak, phrases } from "@/modules/voice/client";
import { Zap, Share2, Copy, Printer } from "lucide-react";

interface Product {
  id: string; name: string; price: string; unit: string;
  imageUrl: string | null; isFavorite: boolean;
  inventory: { quantity: string } | null;
}
interface CartItem { product: Product; qty: number }
interface Customer { id: string; name: string; phone: string | null }

interface SaleResult { saleId: string; number: string; status: string; total: string }
interface QrInfo { id: string; qrString: string | null; amount: string | null; status: string }
interface Receipt {
  number: string; total: string; method: string;
  items: { name: string; qty: number; price: number }[];
  stallLabel: string;
}

const QUICK_AMOUNTS = [20, 50, 100, 200];

export default function CobrarPage() {
  const [stallId, setStallId] = useState("");
  const [stalls, setStalls] = useState<{ id: string; number: string; name: string }[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [search, setSearch] = useState("");
  const [method, setMethod] = useState<"CASH" | "CODI" | "MIXED">("CASH");
  const [cashAmount, setCashAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<SaleResult | null>(null);
  const [qr, setQr] = useState<QrInfo | null>(null);
  const [error, setError] = useState("");
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [customerId, setCustomerId] = useState("");
  const [quickAmount, setQuickAmount] = useState<number | null>(null);
  const [customAmount, setCustomAmount] = useState("");
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [copied, setCopied] = useState(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    fetch("/api/v1/dashboard")
      .then((r) => r.json())
      .then((j) => {
        if (j.ok) {
          setStalls(j.data.stalls);
          if (j.data.stalls.length === 1) setStallId(j.data.stalls[0].id);
        }
      });
  }, []);

  useEffect(() => {
    if (!stallId) return;
    fetch(`/api/v1/products?stallId=${stallId}`)
      .then((r) => r.json())
      .then((j) => j.ok && setProducts(j.data.products));
    fetch(`/api/v1/customers?stallId=${stallId}`)
      .then((r) => r.json())
      .then((j) => j.ok && setCustomers(j.data.customers));
  }, [stallId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q ? products.filter((p) => p.name.toLowerCase().includes(q)) : products;
    return [...list].sort((a, b) => Number(b.isFavorite) - Number(a.isFavorite));
  }, [products, search]);

  const total = cart.reduce((acc, i) => acc + Number(i.product.price) * i.qty, 0);
  const effectiveTotal = quickAmount ?? total;
  const stallLabel = stalls.find((s) => s.id === stallId)
    ? `Puesto ${stalls.find((s) => s.id === stallId)!.number}`
    : "";

  function addToCart(p: Product) {
    setQuickAmount(null); setCustomAmount("");
    setCart((c) => {
      const found = c.find((i) => i.product.id === p.id);
      if (found) return c.map((i) => i.product.id === p.id ? { ...i, qty: i.qty + 1 } : i);
      return [...c, { product: p, qty: 1 }];
    });
  }
  function setQty(productId: string, qty: number) {
    setCart((c) => qty <= 0 ? c.filter((i) => i.product.id !== productId) : c.map((i) => i.product.id === productId ? { ...i, qty } : i));
  }

  function reset() {
    setCart([]); setResult(null); setQr(null); setCashAmount(""); setMethod("CASH"); setError("");
    setQuickAmount(null); setCustomAmount(""); setReceipt(null); setCopied(false); setCustomerId("");
    if (pollRef.current) clearInterval(pollRef.current);
  }

  function receiptText(r: Receipt): string {
    const lines = [
      `🧾 *COMPROBANTE — Puestito*`,
      `${r.stallLabel} · ${new Date().toLocaleString("es-MX", { timeZone: "America/Mexico_City" })}`,
      `Folio: ${r.number}`,
      "",
      ...r.items.map((i) => `• ${i.qty} × ${i.name} — ${fmtMXN(i.qty * i.price)}`),
      "",
      `*TOTAL: ${fmtMXN(r.total)}*`,
      `Pago: ${r.method === "CASH" ? "Efectivo" : r.method === "CODI" ? "CoDi" : "Mixto"}`,
      "Gracias por su compra.",
    ];
    return lines.join("\n");
  }

  function buildReceipt(sale: SaleResult): Receipt {
    return {
      number: sale.number,
      total: sale.total,
      method,
      stallLabel,
      items: quickAmount != null
        ? [{ name: "Venta rápida", qty: 1, price: quickAmount }]
        : cart.map((i) => ({ name: i.product.name, qty: i.qty, price: Number(i.product.price) })),
    };
  }

  async function charge() {
    const isQuick = quickAmount != null;
    if ((!cart.length && !isQuick) || !stallId) return;
    setBusy(true); setError("");
    const res = await fetch("/api/v1/sales", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        stallId,
        items: isQuick
          ? [{ name: "Venta rápida", quantity: 1, unitPrice: quickAmount }]
          : cart.map((i) => ({
              productId: i.product.id, name: i.product.name,
              quantity: i.qty, unitPrice: Number(i.product.price),
            })),
        paymentMethod: method,
        cashAmount: method === "MIXED" ? Number(cashAmount || 0) : undefined,
        customerId: customerId || undefined,
        idempotencyKey: crypto.randomUUID(),
      }),
    });
    const json = await res.json();
    setBusy(false);
    if (!json.ok) { setError(json.error ?? "Error al registrar venta"); return; }

    const sale: SaleResult = json.data;
    setResult(sale);

    if (method === "CASH" || (method === "MIXED" && Number(cashAmount || 0) >= effectiveTotal)) {
      setReceipt(buildReceipt(sale));
      speak(phrases.saleCompleted(sale.total));
      return;
    }

    // CoDi: generar QR dinámico ligado a la venta y esperar webhook
    const qrRes = await fetch("/api/v1/codi/qr", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        stallId, saleId: sale.saleId,
        amount: method === "MIXED" ? effectiveTotal - Number(cashAmount || 0) : effectiveTotal,
      }),
    });
    const qrJson = await qrRes.json();
    if (qrJson.ok) setQr(qrJson.data.qr);

    pollRef.current = setInterval(async () => {
      const s = await fetch(`/api/v1/codi/status?saleId=${sale.saleId}`).then((r) => r.json());
      if (s.ok && s.data.isPaid) {
        if (pollRef.current) clearInterval(pollRef.current);
        setReceipt(buildReceipt(sale));
        speak(phrases.paymentReceived(Number(sale.total)));
      }
    }, 3000);
  }

  useEffect(() => () => { if (pollRef.current) clearInterval(pollRef.current); }, []);

  if (!stallId && stalls.length === 0) {
    return <EmptyState title="No tienes puestos asignados" hint="Contacta a tu administrador de mercado." />;
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Cobrar" subtitle="Registra una venta en tu puesto" />

      {stalls.length > 1 && (
        <select className={inputCls} value={stallId} onChange={(e) => { setStallId(e.target.value); setCart([]); reset(); }}>
          {stalls.map((s) => <option key={s.id} value={s.id}>Puesto {s.number} — {s.name}</option>)}
        </select>
      )}

      {result ? (
        <Card className="p-6 text-center space-y-4">
          {qr && !qr.status?.includes("PAID") ? (
            <>
              <p className="font-bold text-lg">Escanea para pagar {fmtMXN(qr.amount)}</p>
              {qr.qrString ? (
                <div className="mx-auto w-56 h-56 bg-white p-3 rounded-xl">
                  <QRCode value={qr.qrString} size={200} />
                </div>
              ) : (
                <p className="text-sm text-stone-500">Generando QR…</p>
              )}
              <p className="text-sm text-stone-500">Venta {result.number} · esperando pago…</p>
            </>
          ) : (
            <>
              <p className="text-4xl">✅</p>
              <p className="font-bold text-xl">{result.status === "PAID" ? "Venta pagada" : "Venta registrada"}</p>
              <p className="text-2xl font-bold text-[#159B67]">{fmtMXN(result.total)}</p>
              <p className="text-sm text-stone-500">{result.number}</p>
            </>
          )}

          {receipt && (
            <div className="rounded-xl border border-[#e7ded0] bg-[#FFF9ED] p-4 text-left">
              <p className="text-xs font-bold text-stone-500 uppercase tracking-wide mb-2">Comprobante</p>
              <ul className="text-sm space-y-1">
                {receipt.items.map((i, idx) => (
                  <li key={idx} className="flex justify-between text-stone-600">
                    <span>{i.qty} × {i.name}</span>
                    <span>{fmtMXN(i.qty * i.price)}</span>
                  </li>
                ))}
              </ul>
              <div className="flex justify-between font-bold pt-2 mt-2 border-t border-[#e7ded0]">
                <span>Total</span><span>{fmtMXN(receipt.total)}</span>
              </div>
              <div className="flex gap-2 mt-3">
                <Btn
                  variant="ghost" className="flex-1 !py-2 text-xs"
                  onClick={() => {
                    navigator.clipboard.writeText(receiptText(receipt)).catch(() => {});
                    setCopied(true); setTimeout(() => setCopied(false), 1500);
                  }}
                >
                  <Copy size={14} /> {copied ? "Copiado ✓" : "Copiar"}
                </Btn>
                <a
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#e7ded0] px-3 py-2 text-xs font-semibold hover:bg-stone-50"
                  href={`https://wa.me/?text=${encodeURIComponent(receiptText(receipt))}`}
                  target="_blank" rel="noreferrer"
                >
                  <Share2 size={14} /> WhatsApp
                </a>
                <Btn variant="ghost" className="flex-1 !py-2 text-xs" onClick={() => window.print()}>
                  <Printer size={14} /> Imprimir
                </Btn>
              </div>
            </div>
          )}

          <Btn variant="ghost" onClick={reset} className="w-full">Nueva venta</Btn>
        </Card>
      ) : (
        <div className="grid md:grid-cols-5 gap-4">
          {/* Catálogo */}
          <div className="md:col-span-3 space-y-3">
            {/* Venta rápida: importes frecuentes / libre */}
            <Card className="p-3">
              <p className="text-xs font-bold text-stone-500 uppercase tracking-wide mb-2 flex items-center gap-1">
                <Zap size={13} className="text-[#F5BD45]" /> Venta rápida
              </p>
              <div className="flex flex-wrap gap-2">
                {QUICK_AMOUNTS.map((a) => (
                  <button
                    key={a}
                    onClick={() => { setQuickAmount(quickAmount === a ? null : a); setCart([]); }}
                    className={`rounded-full px-4 py-1.5 text-sm font-bold border transition ${
                      quickAmount === a
                        ? "bg-[#F5BD45] border-[#F5BD45] text-[#202923]"
                        : "border-[#e7ded0] bg-white hover:border-[#F5BD45]"
                    }`}
                  >
                    ${a}
                  </button>
                ))}
                <div className="flex items-center gap-1">
                  <span className="text-sm text-stone-400">$</span>
                  <input
                    className="w-20 rounded-full border border-[#e7ded0] px-3 py-1.5 text-sm text-center focus:outline-none focus:ring-2 focus:ring-[#159B67]/40"
                    type="number" min="1" step="0.01" placeholder="Otro"
                    value={customAmount}
                    onChange={(e) => {
                      setCustomAmount(e.target.value);
                      const v = Number(e.target.value);
                      setQuickAmount(e.target.value && v > 0 ? v : null);
                      if (e.target.value) setCart([]);
                    }}
                  />
                </div>
              </div>
              {quickAmount != null && (
                <p className="text-xs text-[#159B67] font-semibold mt-2">
                  Cobro rápido por {fmtMXN(quickAmount)} — toca &quot;Cobrar&quot; abajo.
                </p>
              )}
            </Card>

            <input className={inputCls} placeholder="Buscar producto…" value={search} onChange={(e) => { setSearch(e.target.value); if (e.target.value) setQuickAmount(null); }} disabled={quickAmount != null} />
            {filtered.length === 0 ? (
              <EmptyState title="Sin productos" hint="Agrega productos desde el módulo Productos." />
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {filtered.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => addToCart(p)}
                    disabled={quickAmount != null}
                    className="rounded-xl border border-[#e7ded0] bg-white p-3 text-left hover:border-[#159B67] hover:shadow-sm transition disabled:opacity-40 disabled:hover:border-[#e7ded0]"
                  >
                    <p className="text-sm font-semibold leading-tight line-clamp-2">{p.name}</p>
                    <p className="text-[#159B67] font-bold mt-1">{fmtMXN(p.price)}</p>
                    {p.inventory && Number(p.inventory.quantity) <= 5 && (
                      <p className="text-[10px] text-amber-600">Stock: {p.inventory.quantity}</p>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Carrito */}
          <Card className="md:col-span-2 p-4 h-fit">
            <h2 className="font-bold mb-3">Ticket ({quickAmount != null ? 1 : cart.reduce((a, i) => a + i.qty, 0)})</h2>
            {quickAmount == null && (
            <ul className="space-y-2 max-h-64 overflow-auto">
              {cart.length === 0 && <li className="text-sm text-stone-400 py-4 text-center">Toca un producto para agregarlo</li>}
              {cart.map((i) => (
                <li key={i.product.id} className="flex items-center gap-2 text-sm">
                  <div className="flex-1 min-w-0">
                    <p className="truncate font-medium">{i.product.name}</p>
                    <p className="text-xs text-stone-400">{fmtMXN(i.product.price)} c/u</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button className="h-7 w-7 rounded-lg border border-[#e7ded0]" onClick={() => setQty(i.product.id, i.qty - 1)}>−</button>
                    <span className="w-6 text-center text-sm font-semibold">{i.qty}</span>
                    <button className="h-7 w-7 rounded-lg border border-[#e7ded0]" onClick={() => setQty(i.product.id, i.qty + 1)}>+</button>
                  </div>
                  <span className="w-16 text-right font-semibold">{fmtMXN(Number(i.product.price) * i.qty)}</span>
                </li>
              ))}
            </ul>
            )}

            {quickAmount != null && (
              <div className="rounded-xl bg-[#FFF9ED] border border-[#F5BD45]/50 px-3 py-2 text-sm flex justify-between">
                <span className="text-stone-600">Venta rápida</span>
                <span className="font-bold">{fmtMXN(quickAmount)}</span>
              </div>
            )}

            {customers.length > 0 && (
              <select
                className={inputCls}
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
              >
                <option value="">Cliente: público en general</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}{c.phone ? ` · ${c.phone}` : ""}</option>
                ))}
              </select>
            )}

            <div className="border-t border-[#e7ded0] mt-3 pt-3 space-y-3">
              <div className="flex justify-between font-bold text-lg">
                <span>Total</span><span className="text-[#159B67]">{fmtMXN(effectiveTotal)}</span>
              </div>

              <div className="grid grid-cols-3 gap-1">
                {(["CASH", "CODI", "MIXED"] as const).map((m) => (
                  <button
                    key={m}
                    onClick={() => setMethod(m)}
                    className={`rounded-lg py-2 text-xs font-semibold border ${method === m ? "bg-[#159B67] text-white border-[#159B67]" : "border-[#e7ded0]"}`}
                  >
                    {m === "CASH" ? "Efectivo" : m === "CODI" ? "CoDi" : "Mixto"}
                  </button>
                ))}
              </div>

              {method === "MIXED" && (
                <input
                  className={inputCls}
                  type="number" min="0" step="0.01"
                  placeholder={`Efectivo (máx ${effectiveTotal.toFixed(2)})`}
                  value={cashAmount}
                  onChange={(e) => setCashAmount(e.target.value)}
                />
              )}

              {error && <p className="text-sm text-red-600">{error}</p>}
              <Btn className="w-full" onClick={charge} disabled={busy || (!cart.length && quickAmount == null)}>
                {busy ? "Procesando…" : `Cobrar ${fmtMXN(effectiveTotal)}`}
              </Btn>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
