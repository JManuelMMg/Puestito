"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { QRCode } from "react-qr-code";
import { Card, Btn, PageHeader, fmtMXN, inputCls, EmptyState } from "@/components/puestito/ui";
import { speak, phrases } from "@/modules/voice/client";

interface Product {
  id: string; name: string; price: string; unit: string;
  imageUrl: string | null; isFavorite: boolean;
  inventory: { quantity: string } | null;
}
interface CartItem { product: Product; qty: number }

interface SaleResult { saleId: string; number: string; status: string; total: string }
interface QrInfo { id: string; qrString: string | null; amount: string | null; status: string }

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
  }, [stallId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q ? products.filter((p) => p.name.toLowerCase().includes(q)) : products;
    return [...list].sort((a, b) => Number(b.isFavorite) - Number(a.isFavorite));
  }, [products, search]);

  const total = cart.reduce((acc, i) => acc + Number(i.product.price) * i.qty, 0);

  function addToCart(p: Product) {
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
    if (pollRef.current) clearInterval(pollRef.current);
  }

  async function charge() {
    if (!cart.length || !stallId) return;
    setBusy(true); setError("");
    const res = await fetch("/api/v1/sales", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        stallId,
        items: cart.map((i) => ({
          productId: i.product.id, name: i.product.name,
          quantity: i.qty, unitPrice: Number(i.product.price),
        })),
        paymentMethod: method,
        cashAmount: method === "MIXED" ? Number(cashAmount || 0) : undefined,
        idempotencyKey: crypto.randomUUID(),
      }),
    });
    const json = await res.json();
    setBusy(false);
    if (!json.ok) { setError(json.error ?? "Error al registrar venta"); return; }

    const sale: SaleResult = json.data;
    setResult(sale);

    if (method === "CASH" || (method === "MIXED" && Number(cashAmount || 0) >= total)) {
      speak(phrases.saleCompleted(sale.total));
      setTimeout(reset, 2500);
      return;
    }

    // CoDi: generar QR dinámico ligado a la venta y esperar webhook
    const qrRes = await fetch("/api/v1/codi/qr", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        stallId, saleId: sale.saleId,
        amount: method === "MIXED" ? total - Number(cashAmount || 0) : total,
      }),
    });
    const qrJson = await qrRes.json();
    if (qrJson.ok) setQr(qrJson.data.qr);

    pollRef.current = setInterval(async () => {
      const s = await fetch(`/api/v1/codi/status?saleId=${sale.saleId}`).then((r) => r.json());
      if (s.ok && s.data.isPaid) {
        if (pollRef.current) clearInterval(pollRef.current);
        speak(phrases.paymentReceived(Number(sale.total)));
        setTimeout(reset, 3000);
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
          <Btn variant="ghost" onClick={reset} className="w-full">Nueva venta</Btn>
        </Card>
      ) : (
        <div className="grid md:grid-cols-5 gap-4">
          {/* Catálogo */}
          <div className="md:col-span-3 space-y-3">
            <input className={inputCls} placeholder="Buscar producto…" value={search} onChange={(e) => setSearch(e.target.value)} />
            {filtered.length === 0 ? (
              <EmptyState title="Sin productos" hint="Agrega productos desde el módulo Productos." />
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {filtered.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => addToCart(p)}
                    className="rounded-xl border border-[#e7ded0] bg-white p-3 text-left hover:border-[#159B67] hover:shadow-sm transition"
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
            <h2 className="font-bold mb-3">Ticket ({cart.reduce((a, i) => a + i.qty, 0)})</h2>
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

            <div className="border-t border-[#e7ded0] mt-3 pt-3 space-y-3">
              <div className="flex justify-between font-bold text-lg">
                <span>Total</span><span className="text-[#159B67]">{fmtMXN(total)}</span>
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
                  placeholder={`Efectivo (máx ${total.toFixed(2)})`}
                  value={cashAmount}
                  onChange={(e) => setCashAmount(e.target.value)}
                />
              )}

              {error && <p className="text-sm text-red-600">{error}</p>}
              <Btn className="w-full" onClick={charge} disabled={busy || !cart.length}>
                {busy ? "Procesando…" : `Cobrar ${fmtMXN(total)}`}
              </Btn>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
