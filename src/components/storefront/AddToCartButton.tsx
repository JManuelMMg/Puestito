"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { cartApi } from "@/lib/storefront/cart-client";

export default function AddToCartButton({
  productId,
  inStock,
  variants,
}: {
  productId: string;
  inStock: boolean;
  variants: { id: string; name: string; price: number }[];
}) {
  const router = useRouter();
  const [variantId, setVariantId] = useState<string | null>(variants[0]?.id ?? null);
  const [qty, setQty] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState(false);

  async function add() {
    setLoading(true);
    setError(null);
    try {
      await cartApi.addItem(productId, variantId, qty);
      setAdded(true);
      setTimeout(() => setAdded(false), 2000);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo agregar");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-3">
      {variants.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {variants.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => setVariantId(v.id)}
              className={`rounded-xl border px-3 py-2 text-sm ${
                variantId === v.id
                  ? "border-emerald-600 bg-emerald-50 text-emerald-800 font-semibold"
                  : "border-gray-200 text-gray-600 hover:border-gray-300"
              }`}
            >
              {v.name}
            </button>
          ))}
        </div>
      )}
      <div className="flex items-center gap-3">
        <div className="flex items-center rounded-xl border border-gray-300">
          <button
            type="button"
            onClick={() => setQty((q) => Math.max(1, q - 1))}
            className="px-3 py-2 text-gray-500 hover:text-gray-800"
            aria-label="Menos"
          >
            −
          </button>
          <span className="w-10 text-center text-sm font-semibold">{qty}</span>
          <button
            type="button"
            onClick={() => setQty((q) => Math.min(999, q + 1))}
            className="px-3 py-2 text-gray-500 hover:text-gray-800"
            aria-label="Más"
          >
            +
          </button>
        </div>
        <button
          type="button"
          onClick={add}
          disabled={!inStock || loading}
          className="flex-1 rounded-xl bg-emerald-700 text-white py-3 text-sm font-semibold hover:bg-emerald-800 disabled:opacity-50 transition-colors"
        >
          {loading ? "Agregando…" : added ? "✓ Agregado" : "Agregar al pedido"}
        </button>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}
