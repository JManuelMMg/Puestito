"use client";

import { useMemo, useState } from "react";
import { Search, ShoppingBag, Plus, Minus, X, Package, CheckCircle2, Store } from "lucide-react";
import { fmtMXN } from "@/components/puestito/ui";

export interface CatalogProduct {
  id: string;
  name: string;
  description: string | null;
  imageUrl: string | null;
  price: number;
  promoPrice: number | null;
  unit: string;
  categoryId: string | null;
  available: number | null; // null = sin control de stock
}

interface Props {
  marketId: string;
  marketName: string;
  stallId: string;
  stallName: string;
  stallNumber: string;
  categories: { id: string; name: string }[];
  products: CatalogProduct[];
}

const UNIT_LABEL: Record<string, string> = {
  PIECE: "Pieza",
  KILOGRAM: "Kilogramo",
  GRAM: "Gramo",
  LITER: "Litro",
  PACKAGE: "Paquete",
  BOX: "Caja",
  DOZEN: "Docena",
};

type CartLine = { product: CatalogProduct; qty: number };

/** Precio efectivo: promoción si existe y es menor al precio normal. */
function unitPrice(p: CatalogProduct) {
  return p.promoPrice != null && p.promoPrice < p.price ? p.promoPrice : p.price;
}

export default function StallCatalog({
  marketName,
  stallId,
  stallName,
  stallNumber,
  categories,
  products,
}: Props) {
  const [query, setQuery] = useState("");
  const [categoryId, setCategoryId] = useState<string>("all");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [orderNumber, setOrderNumber] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryId !== "all" && p.categoryId !== categoryId) return false;
      if (q && !p.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [products, query, categoryId]);

  const cartCount = cart.reduce((a, l) => a + l.qty, 0);
  const cartTotal = cart.reduce((a, l) => a + l.qty * unitPrice(l.product), 0);

  function addToCart(p: CatalogProduct) {
    setCart((prev) => {
      const found = prev.find((l) => l.product.id === p.id);
      if (found) {
        const maxed =
          p.available != null && found.qty + 1 > p.available ? found.qty : found.qty + 1;
        return prev.map((l) => (l.product.id === p.id ? { ...l, qty: maxed } : l));
      }
      return [...prev, { product: p, qty: 1 }];
    });
    setDrawerOpen(true);
  }

  function setQty(productId: string, qty: number) {
    setCart((prev) =>
      qty <= 0
        ? prev.filter((l) => l.product.id !== productId)
        : prev.map((l) => {
            if (l.product.id !== productId) return l;
            const capped =
              l.product.available != null ? Math.min(qty, l.product.available) : qty;
            return { ...l, qty: capped };
          }),
    );
  }

  async function submitOrder() {
    setSubmitting(true);
    setError("");
    try {
      const res = await fetch("/api/v1/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          stallId,
          customerName: customerName || undefined,
          customerPhone: customerPhone || undefined,
          notes: notes || undefined,
          items: cart.map((l) => ({ productId: l.product.id, quantity: l.qty })),
        }),
      });
      const json = await res.json();
      if (!json.ok) {
        setError(json.error ?? "No se pudo crear el pedido");
        return;
      }
      setOrderNumber(json.data.number);
      setCart([]);
      setCustomerName("");
      setCustomerPhone("");
      setNotes("");
    } catch {
      setError("Error de conexión. Intenta de nuevo.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      {/* Buscador + categorías */}
      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Buscar en puesto ${stallNumber}…`}
            className="w-full rounded-full border border-[#E4E9E6] bg-white pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#168653]/40"
          />
        </div>
      </div>

      {categories.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-2 mb-5 -mx-1 px-1">
          <button
            onClick={() => setCategoryId("all")}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              categoryId === "all"
                ? "bg-[#168653] text-white"
                : "bg-white border border-[#E4E9E6] text-stone-600 hover:border-[#168653]/50"
            }`}
          >
            Todos
          </button>
          {categories.map((c) => (
            <button
              key={c.id}
              onClick={() => setCategoryId(c.id)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                categoryId === c.id
                  ? "bg-[#168653] text-white"
                  : "bg-white border border-[#E4E9E6] text-stone-600 hover:border-[#168653]/50"
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>
      )}

      {/* Grid de productos estilo storefront */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#E4E9E6] bg-white p-12 text-center text-stone-400">
          <Package size={36} className="mx-auto mb-2 text-stone-300" />
          No hay productos{query ? ` para “${query}”` : ""} en este puesto.
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
          {filtered.map((p) => {
            const out = p.available != null && p.available <= 0;
            return (
              <div
                key={p.id}
                className="bg-white rounded-2xl border border-[#E4E9E6] overflow-hidden shadow-sm flex flex-col hover:shadow-md transition"
              >
                <div className="h-36 sm:h-40 bg-[#E8F5EE] relative">
                  {p.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.imageUrl} alt={p.name} className="h-full w-full object-cover" />
                  ) : (
                    <div className="absolute inset-0 grid place-items-center">
                      <Package size={40} className="text-[#168653]/25" />
                    </div>
                  )}
                  {out && (
                    <span className="absolute top-2 left-2 rounded-full bg-black/60 text-white text-[10px] font-bold px-2 py-0.5">
                      Agotado
                    </span>
                  )}
                  {!out && unitPrice(p) !== p.price && (
                    <span className="absolute top-2 right-2 rounded-full bg-[#F2B544] text-[#17221C] text-[10px] font-extrabold px-2 py-0.5">
                      Promo
                    </span>
                  )}
                  {p.available != null && !out && p.available <= 5 && (
                    <span className="absolute bottom-2 left-2 rounded-full bg-white/95 text-[#8a5a00] text-[10px] font-bold px-2 py-0.5 shadow-sm">
                      Quedan {p.available}
                    </span>
                  )}
                </div>
                <div className="p-3 flex flex-col flex-1">
                  <p className="text-sm font-semibold text-[#17221C] line-clamp-2 leading-snug">{p.name}</p>
                  <p className="text-[11px] text-stone-400 mt-0.5">por {UNIT_LABEL[p.unit] ?? p.unit.toLowerCase()}</p>
                  <div className="mt-auto pt-2.5 flex items-end justify-between gap-2">
                    <div>
                      {unitPrice(p) !== p.price && (
                        <p className="text-[11px] text-stone-400 line-through">{fmtMXN(p.price)}</p>
                      )}
                      <p className="font-extrabold text-[#17221C]">{fmtMXN(unitPrice(p))}</p>
                    </div>
                    <button
                      onClick={() => !out && addToCart(p)}
                      disabled={out}
                      className="grid h-9 w-9 place-items-center rounded-full bg-[#168653] text-white hover:bg-[#105C3B] active:scale-90 disabled:opacity-40 transition"
                      aria-label={`Agregar ${p.name}`}
                    >
                      <Plus size={18} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Barra flotante del carrito */}
      {cartCount > 0 && !orderNumber && (
        <button
          onClick={() => { setError(""); setDrawerOpen(true); }}
          className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-40 flex items-center gap-3 rounded-full bg-[#168653] text-white pl-5 pr-2 py-2 shadow-xl shadow-[#168653]/30 hover:bg-[#105C3B] transition"
        >
          <ShoppingBag size={18} />
          <span className="text-sm font-semibold">{cartCount} producto{cartCount === 1 ? "" : "s"}</span>
          <span className="rounded-full bg-[#F2B544] text-[#17221C] text-sm font-bold px-3 py-1">
            {fmtMXN(cartTotal)}
          </span>
        </button>
      )}

      {/* Drawer del pedido */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-black/40" onClick={() => setDrawerOpen(false)} />
          <div className="relative w-full max-w-md bg-white h-full flex flex-col shadow-2xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E4E9E6]">
              <div>
                <h2 className="font-bold text-[#17221C]">Tu pedido</h2>
                <p className="text-xs text-stone-400">{marketName} · Puesto {stallNumber} · {stallName}</p>
              </div>
              <button onClick={() => setDrawerOpen(false)} className="p-2 rounded-full hover:bg-stone-100" aria-label="Cerrar">
                <X size={20} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
              {orderNumber ? (
                <div className="text-center py-10">
                  <CheckCircle2 size={56} className="mx-auto text-[#168653] mb-4" />
                  <h3 className="text-xl font-bold text-[#17221C]">Pedido enviado</h3>
                  <p className="text-sm text-stone-500 mt-1">
                    Folio <span className="font-bold text-[#168653]">{orderNumber}</span>
                  </p>
                  <p className="text-sm text-stone-500 mt-3 leading-relaxed">
                    El puesto te confirmará tu pedido. Recoge en el mercado y paga
                    en el punto de venta (efectivo o CoDi).
                  </p>
                  <button
                    onClick={() => { setOrderNumber(null); setDrawerOpen(false); }}
                    className="mt-6 rounded-full bg-[#168653] text-white font-semibold px-6 py-2.5 text-sm hover:bg-[#105C3B]"
                  >
                    Seguir comprando
                  </button>
                </div>
              ) : cart.length === 0 ? (
                <div className="text-center py-12 text-stone-400">
                  <ShoppingBag size={40} className="mx-auto mb-3 text-stone-300" />
                  Tu pedido está vacío. Agrega productos del puesto.
                </div>
              ) : (
                <>
                  {cart.map((l) => (
                    <div key={l.product.id} className="flex items-center gap-3">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-[#17221C] truncate">{l.product.name}</p>
                        <p className="text-xs text-stone-400">
                          {unitPrice(l.product) !== l.product.price && (
                            <span className="line-through mr-1">{fmtMXN(l.product.price)}</span>
                          )}
                          {fmtMXN(unitPrice(l.product))} c/u
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => setQty(l.product.id, l.qty - 1)}
                          className="h-8 w-8 grid place-items-center rounded-full border border-[#E4E9E6] hover:bg-stone-50"
                          aria-label="Quitar uno"
                        >
                          <Minus size={14} />
                        </button>
                        <span className="w-6 text-center text-sm font-bold">{l.qty}</span>
                        <button
                          onClick={() => setQty(l.product.id, l.qty + 1)}
                          className="h-8 w-8 grid place-items-center rounded-full border border-[#E4E9E6] hover:bg-stone-50"
                          aria-label="Agregar uno"
                        >
                          <Plus size={14} />
                        </button>
                      </div>
                      <p className="w-20 text-right text-sm font-bold text-[#17221C]">
                        {fmtMXN(l.qty * unitPrice(l.product))}
                      </p>
                    </div>
                  ))}

                  <div className="pt-3 border-t border-[#E4E9E6] space-y-2.5">
                    <input
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Tu nombre (opcional)"
                      className="w-full rounded-xl border border-[#E4E9E6] px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#168653]/40"
                    />
                    <input
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="WhatsApp / teléfono (opcional)"
                      inputMode="tel"
                      className="w-full rounded-xl border border-[#E4E9E6] px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#168653]/40"
                    />
                    <textarea
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Notas para el puesto (opcional)"
                      rows={2}
                      className="w-full rounded-xl border border-[#E4E9E6] px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#168653]/40"
                    />
                  </div>
                </>
              )}
            </div>

            {!orderNumber && cart.length > 0 && (
              <div className="border-t border-[#E4E9E6] px-5 py-4">
                {error && <p className="text-sm text-red-600 mb-2">{error}</p>}
                <div className="flex items-center justify-between mb-3">
                  <span className="text-sm text-stone-500">Total estimado</span>
                  <span className="text-lg font-bold text-[#17221C]">{fmtMXN(cartTotal)}</span>
                </div>
                <button
                  onClick={submitOrder}
                  disabled={submitting}
                  className="w-full rounded-xl bg-[#168653] text-white font-bold py-3.5 text-sm hover:bg-[#105C3B] disabled:opacity-50 transition flex items-center justify-center gap-2"
                >
                  <Store size={17} />
                  {submitting ? "Enviando…" : "Hacer pedido para recoger"}
                </button>
                <p className="text-[11px] text-stone-400 text-center mt-2">
                  El pago se realiza al recoger en el puesto. Sin pago en línea por ahora.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
