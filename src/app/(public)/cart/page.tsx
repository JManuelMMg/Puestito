"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { cartApi, type CartData } from "@/lib/storefront/cart-client";
import { fmtMXN } from "@/lib/format";
import { Trash2, Minus, Plus, Ticket, ArrowRight } from "lucide-react";

export default function CartPage() {
  const [cart, setCart] = useState<CartData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [coupon, setCoupon] = useState("");
  const [couponMsg, setCouponMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await cartApi.get();
      setCart(data.cart);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error cargando el carrito");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function changeQty(id: string, qty: number) {
    try {
      const { cart: c } = await cartApi.updateItem(id, qty);
      setCart(c);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    }
  }

  async function remove(id: string) {
    try {
      const { cart: c } = await cartApi.removeItem(id);
      setCart(c);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    }
  }

  async function applyCoupon() {
    setCouponMsg(null);
    try {
      await cartApi.applyCoupon(coupon);
      setCouponMsg("Cupón aplicado");
      await load();
    } catch (e) {
      setCouponMsg(e instanceof Error ? e.message : "Cupón inválido");
    }
  }

  if (loading) {
    return <div className="max-w-4xl mx-auto px-4 py-16 text-center text-gray-400">Cargando carrito…</div>;
  }

  if (!cart || cart.items.length === 0) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center">
        <p className="text-5xl mb-4">🛒</p>
        <h1 className="text-xl font-bold text-gray-900">Tu pedido está vacío</h1>
        <p className="text-gray-500 mt-2">Explora el catálogo y agrega productos.</p>
        <Link
          href="/productos"
          className="inline-flex mt-6 rounded-xl bg-emerald-700 text-white px-6 py-3 text-sm font-semibold hover:bg-emerald-800"
        >
          Ver productos
        </Link>
      </div>
    );
  }

  // Agrupar visualmente por puesto.
  const byStall = cart.items.reduce<Record<string, typeof cart.items>>((acc, i) => {
    const key = `${i.stall.id}`;
    (acc[key] ??= []).push(i);
    return acc;
  }, {});

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Tu pedido</h1>
      {error && <p className="mb-4 text-sm text-red-600">{error}</p>}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {Object.entries(byStall).map(([stallId, items]) => (
            <div key={stallId} className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
              <div className="px-4 py-3 bg-gray-50 border-b border-gray-100">
                <p className="text-sm font-semibold text-gray-900">
                  Puesto {items[0].stall.number} — {items[0].stall.name}
                </p>
              </div>
              <ul className="divide-y divide-gray-100">
                {items.map((i) => (
                  <li key={i.id} className="flex items-center gap-4 p-4">
                    <div className="w-14 h-14 rounded-xl bg-gray-100 flex items-center justify-center shrink-0 overflow-hidden">
                      {i.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={i.imageUrl} alt={i.name} className="h-full w-full object-cover" />
                      ) : (
                        <span className="text-xl">🛒</span>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-gray-900 truncate">{i.name}</p>
                      {i.variantName && <p className="text-xs text-gray-500">{i.variantName}</p>}
                      <p className="text-sm text-gray-500">{fmtMXN(i.unitPrice)} c/u</p>
                    </div>
                    <div className="flex items-center rounded-lg border border-gray-200">
                      <button onClick={() => changeQty(i.id, i.quantity - 1)} className="p-2 text-gray-500 hover:text-gray-800" aria-label="Menos">
                        <Minus size={14} />
                      </button>
                      <span className="w-8 text-center text-sm font-semibold">{i.quantity}</span>
                      <button onClick={() => changeQty(i.id, i.quantity + 1)} className="p-2 text-gray-500 hover:text-gray-800" aria-label="Más">
                        <Plus size={14} />
                      </button>
                    </div>
                    <p className="w-20 text-right font-semibold text-gray-900">{fmtMXN(i.total)}</p>
                    <button onClick={() => remove(i.id)} className="p-2 text-gray-400 hover:text-red-600" aria-label="Quitar">
                      <Trash2 size={16} />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* Resumen */}
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-gray-200 p-5">
            <h2 className="font-bold text-gray-900 mb-4">Resumen</h2>
            <div className="flex justify-between text-sm text-gray-600 mb-1">
              <span>Subtotal</span>
              <span>{fmtMXN(cart.subtotal)}</span>
            </div>
            {cart.couponCode && (
              <div className="flex justify-between text-sm text-emerald-700 mb-1">
                <span>Cupón {cart.couponCode}</span>
                <button
                  onClick={async () => { await cartApi.removeCoupon(); await load(); }}
                  className="text-xs text-gray-400 hover:text-red-600"
                >
                  quitar
                </button>
              </div>
            )}
            <div className="border-t border-gray-100 mt-3 pt-3 flex justify-between font-bold text-gray-900">
              <span>Total</span>
              <span>{fmtMXN(cart.subtotal)}</span>
            </div>
            <p className="text-xs text-gray-400 mt-2">El descuento del cupón se aplica al confirmar.</p>

            <div className="mt-4 flex gap-2">
              <input
                value={coupon}
                onChange={(e) => setCoupon(e.target.value)}
                placeholder="Código de cupón"
                className="flex-1 rounded-xl border border-gray-300 px-3 py-2 text-sm"
              />
              <button
                onClick={applyCoupon}
                className="rounded-xl border border-gray-300 px-3 py-2 text-sm font-medium text-gray-600 hover:border-emerald-500 flex items-center gap-1"
              >
                <Ticket size={14} /> Aplicar
              </button>
            </div>
            {couponMsg && <p className="mt-2 text-xs text-gray-500">{couponMsg}</p>}

            <Link
              href="/checkout"
              className="mt-4 w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 text-white py-3 text-sm font-semibold hover:bg-emerald-800 transition-colors"
            >
              Ir a pagar <ArrowRight size={16} />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
