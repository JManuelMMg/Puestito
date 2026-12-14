"use client";

import { useMemo, useState } from "react";
import { Check, Minus, Package, Plus, Search, ShoppingBasket, Trash2, X } from "lucide-react";
import { Btn, fmtMXN, inputCls } from "@/components/puestito/ui";
import { apiFetch } from "@/lib/fetch";
import {
  PRODUCT_TEMPLATES,
  TEMPLATE_CATEGORIES,
  presentationLabel,
  type ProductTemplate,
  type TemplateCategory,
} from "@/lib/product-templates";
import { unitLabel } from "@/lib/units";

/** Un renglón de la canasta: la plantilla con el precio y las existencias que pone el vendedor. */
interface BasketLine {
  t: ProductTemplate;
  /** "pack": se vende el paquete/caja completo; "piece": se vende suelto por pieza. */
  sellAs: "pack" | "piece";
  price: string;
  /** Paquetes (o kilos/piezas si no viene en paquete) que tiene el vendedor. */
  qty: number;
}

const hasPack = (t: ProductTemplate) => !!t.packSize && t.packSize > 1;

function defaultPrice(t: ProductTemplate, sellAs: BasketLine["sellAs"]) {
  if (sellAs === "piece" && t.packSize) return String(Math.ceil(t.suggestedPrice / t.packSize));
  return String(t.suggestedPrice);
}

/** Lo que se manda a la API para cada renglón. */
function toItem(l: BasketLine) {
  const piece = l.sellAs === "piece" && hasPack(l.t);
  return {
    name: l.t.name,
    price: Number(l.price || 0),
    unit: piece ? "PIECE" : l.t.unit,
    content: l.t.content,
    packSize: l.t.packSize,
    // Si vende por pieza, sus existencias son paquetes × piezas por paquete.
    initialStock: piece ? l.qty * (l.t.packSize ?? 1) : l.qty,
  };
}

export default function TemplateBasket({
  stallId,
  existingNames,
  onClose,
  onCreated,
}: {
  stallId: string;
  existingNames: string[];
  onClose: () => void;
  onCreated: (msg: string) => void;
}) {
  const [cat, setCat] = useState<TemplateCategory | "Todos">("Todos");
  const [q, setQ] = useState("");
  const [basket, setBasket] = useState<BasketLine[]>([]);
  const [showBasket, setShowBasket] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const have = useMemo(() => new Set(existingNames.map((n) => n.trim().toLowerCase())), [existingNames]);
  const inBasket = useMemo(() => new Set(basket.map((l) => l.t.id)), [basket]);

  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    return PRODUCT_TEMPLATES.filter(
      (t) => (cat === "Todos" || t.category === cat) && (!term || t.name.toLowerCase().includes(term) || t.content.toLowerCase().includes(term)),
    );
  }, [cat, q]);

  function toggle(t: ProductTemplate) {
    setBasket((b) =>
      b.some((l) => l.t.id === t.id)
        ? b.filter((l) => l.t.id !== t.id)
        : [...b, { t, sellAs: "pack", price: defaultPrice(t, "pack"), qty: 1 }],
    );
  }

  function update(id: string, patch: Partial<BasketLine>) {
    setBasket((b) => b.map((l) => (l.t.id === id ? { ...l, ...patch } : l)));
  }

  const invalid = basket.some((l) => !(Number(l.price) > 0));

  async function create() {
    if (!basket.length || invalid) return;
    setSaving(true);
    setError("");
    try {
      const res = await apiFetch("/api/v1/products/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stallId, items: basket.map(toItem) }),
      });
      const j = await res.json().catch(() => null);
      if (!res.ok || !j?.ok) throw new Error(j?.error ?? "No se pudieron crear los productos");
      const made = j.data.created.length as number;
      const skipped = j.data.skipped.length as number;
      onCreated(
        `${made === 1 ? "Se creó 1 producto" : `Se crearon ${made} productos`}` +
          (skipped ? ` · ${skipped} ya los tenías y no se duplicaron` : ""),
      );
    } catch (e) {
      setError(e instanceof TypeError ? "Sin señal. Revisa tu conexión e intenta de nuevo." : e instanceof Error ? e.message : "Error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-3 motion-safe:animate-[fadeUp_.3s_ease-out]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-lg font-bold text-[#302D24]">Agregar desde plantillas</p>
          <p className="text-base text-[#3D392F]">Toca los productos que vendes. Ya traen su contenido y cuántas piezas vienen por paquete.</p>
        </div>
        <button onClick={onClose} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-[#3D392F] hover:bg-[#F3E9D7]" aria-label="Cerrar plantillas">
          <X size={20} />
        </button>
      </div>

      <label className="relative block">
        <Search size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#6E675A]" aria-hidden />
        <input className={`${inputCls} pl-10`} placeholder="Buscar: refresco, arroz, 1 L…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar plantilla" />
      </label>

      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Categorías">
        {(["Todos", ...TEMPLATE_CATEGORIES] as const).map((c) => (
          <button
            key={c}
            role="tab"
            aria-selected={cat === c}
            onClick={() => setCat(c)}
            className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition-colors ${cat === c ? "bg-[#302D24] text-white" : "bg-[#F3E9D7] text-[#3D392F] hover:bg-[#E9DCC4]"}`}
          >
            {c}
          </button>
        ))}
      </div>

      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((t) => {
          const picked = inBasket.has(t.id);
          const owned = have.has(t.name.toLowerCase());
          return (
            <li key={t.id}>
              <button
                onClick={() => !owned && toggle(t)}
                disabled={owned}
                aria-pressed={picked}
                className={`flex w-full items-center gap-3 rounded-2xl border-2 p-3 text-left transition-all active:scale-[0.98] ${
                  owned ? "cursor-not-allowed border-[#E4D8C3] bg-[#FBF6EC] opacity-60" : picked ? "border-[#1E7A4C] bg-[#E8F3EC]" : "border-[#E4D8C3] bg-white hover:border-[#B75D29]"
                }`}
              >
                <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${picked ? "bg-[#1E7A4C] text-white" : "bg-[#FDF3DC] text-[#B75D29]"}`}>
                  {picked ? <Check size={22} className="motion-safe:animate-[popIn_.25s_ease-out]" /> : <Package size={22} />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-base font-semibold text-[#302D24]">{t.name}</span>
                  <span className="block text-sm text-[#5C564A]">{presentationLabel(t) || unitLabel(t.unit)}</span>
                  <span className="block text-sm font-semibold text-[#B75D29]">
                    {owned ? "Ya está en tu catálogo" : `Sugerido ${fmtMXN(t.suggestedPrice)} / ${unitLabel(t.unit).toLowerCase()}`}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
        {list.length === 0 && <li className="text-base text-[#3D392F]">No hay plantillas con “{q}”. Puedes crearlo a mano con “+ Agregar”.</li>}
      </ul>

      {/* Barra de la canasta: siempre a la mano mientras se eligen productos. */}
      {basket.length > 0 && !showBasket && (
        <div className="sticky bottom-24 z-30 md:bottom-4 motion-safe:animate-[fadeUp_.25s_ease-out]">
          <button
            onClick={() => setShowBasket(true)}
            className="flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl bg-[#302D24] px-5 text-white shadow-xl"
          >
            <span className="flex items-center gap-2 whitespace-nowrap text-base font-bold">
              <ShoppingBasket size={22} aria-hidden />
              Canasta ({basket.length})
            </span>
            <span className="whitespace-nowrap text-base font-semibold">Revisar →</span>
          </button>
        </div>
      )}

      {showBasket && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/40 sm:items-center" role="dialog" aria-modal="true" aria-label="Canasta de productos">
          <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 motion-safe:animate-[fadeUp_.3s_ease-out] sm:rounded-3xl">
            <div className="flex items-center justify-between">
              <p className="flex items-center gap-2 text-lg font-bold text-[#302D24]">
                <ShoppingBasket size={22} aria-hidden /> Tu canasta ({basket.length})
              </p>
              <button onClick={() => setShowBasket(false)} className="grid h-10 w-10 place-items-center rounded-xl hover:bg-[#F3E9D7]" aria-label="Seguir eligiendo">
                <X size={20} />
              </button>
            </div>
            <p className="mt-1 text-base text-[#3D392F]">Pon tu precio y cuántos tienes. Lo puedes cambiar después.</p>

            <ul className="mt-4 space-y-3">
              {basket.map((l) => {
                const pack = hasPack(l.t);
                const piece = pack && l.sellAs === "piece";
                const kind = l.t.unit === "BOX" ? "cajas" : "paquetes";
                const qtyLabel = pack ? kind : unitLabel(l.t.unit).toLowerCase() === "kilogramo" ? "kg" : "piezas";
                return (
                  <li key={l.t.id} className="rounded-2xl border-2 border-[#E4D8C3] p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-base font-bold text-[#302D24]">{l.t.name}</p>
                        <p className="text-sm text-[#5C564A]">
                          Contenido: <b>{l.t.content}</b>
                          {pack && <> · viene en {l.t.unit === "BOX" ? "caja" : "paquete"} de <b>{l.t.packSize} pzas</b></>}
                        </p>
                      </div>
                      <button onClick={() => toggle(l.t)} className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-[#7A1F1F] hover:bg-[#FBEAEA]" aria-label={`Quitar ${l.t.name}`}>
                        <Trash2 size={18} />
                      </button>
                    </div>

                    {pack && (
                      <div className="mt-3 grid grid-cols-2 gap-1 rounded-xl bg-[#F3E9D7] p-1" role="radiogroup" aria-label="Cómo lo vendes">
                        {(["pack", "piece"] as const).map((v) => (
                          <button
                            key={v}
                            role="radio"
                            aria-checked={l.sellAs === v}
                            onClick={() => update(l.t.id, { sellAs: v, price: defaultPrice(l.t, v) })}
                            className={`min-h-10 rounded-lg text-sm font-bold transition-colors ${l.sellAs === v ? "bg-white text-[#302D24] shadow-sm" : "text-[#5C564A]"}`}
                          >
                            {v === "pack" ? `Por ${l.t.unit === "BOX" ? "caja" : "paquete"}` : "Por pieza (suelto)"}
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="mt-3 grid grid-cols-2 gap-3">
                      <label className="block">
                        <span className="text-sm font-semibold text-[#3D392F]">
                          Precio por {piece ? "pieza" : pack ? (l.t.unit === "BOX" ? "caja" : "paquete") : unitLabel(l.t.unit).toLowerCase()}
                        </span>
                        <input
                          className={`${inputCls} mt-1 ${Number(l.price) > 0 ? "" : "border-[#D94B4B]"}`}
                          type="number"
                          inputMode="decimal"
                          min="0"
                          step="0.5"
                          value={l.price}
                          onChange={(e) => update(l.t.id, { price: e.target.value })}
                        />
                      </label>
                      <div>
                        <span className="text-sm font-semibold text-[#3D392F]">Tengo ({qtyLabel})</span>
                        <div className="mt-1 flex items-center gap-1">
                          <button onClick={() => update(l.t.id, { qty: Math.max(0, l.qty - 1) })} className="grid h-11 w-11 place-items-center rounded-xl border-2 border-[#E4D8C3]" aria-label="Uno menos">
                            <Minus size={16} />
                          </button>
                          <input
                            className="h-11 w-14 rounded-xl border-2 border-[#E4D8C3] text-center text-base font-bold tnum"
                            type="number"
                            inputMode="numeric"
                            min="0"
                            value={l.qty}
                            onChange={(e) => update(l.t.id, { qty: Math.max(0, Math.floor(Number(e.target.value) || 0)) })}
                            aria-label={`Cantidad de ${qtyLabel}`}
                          />
                          <button onClick={() => update(l.t.id, { qty: l.qty + 1 })} className="grid h-11 w-11 place-items-center rounded-xl border-2 border-[#E4D8C3]" aria-label="Uno más">
                            <Plus size={16} />
                          </button>
                        </div>
                      </div>
                    </div>
                    {piece && (
                      <p className="mt-2 text-sm text-[#1E7A4C]">
                        = {l.qty * (l.t.packSize ?? 1)} piezas en tu inventario
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>

            {error && <p className="mt-3 rounded-xl bg-[#FBEAEA] px-3 py-2 text-base text-[#96281B]" role="alert">{error}</p>}
            {invalid && <p className="mt-3 text-sm text-[#96281B]">Pon un precio mayor a $0 en cada producto.</p>}
            <Btn className="mt-4 w-full" onClick={() => void create()} disabled={saving || invalid || basket.length === 0}>
              {saving ? "Creando…" : `Crear ${basket.length} producto${basket.length === 1 ? "" : "s"}`}
            </Btn>
          </div>
        </div>
      )}
    </div>
  );
}
