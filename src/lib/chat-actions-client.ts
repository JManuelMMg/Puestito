"use client";

import { apiFetch } from "@/lib/fetch";
import { cartApi } from "@/lib/storefront/cart-client";
import type { ChatProposal } from "@/modules/chat/types";

/** Clave con la que el chat deja un ticket listo para la pantalla Cobrar. */
export const POS_PREFILL_KEY = "puestito:pos-prefill";

export interface PosPrefillItem {
  productId: string;
  name: string;
  quantity: number;
  unit: string;
}

export interface ProposalResult {
  ok: boolean;
  message: string;
  /** Ruta interna a la que conviene ir después (p. ej. el carrito o Cobrar). */
  next?: { label: string; href: string };
}

async function sellerCall(url: string, method: string, body: unknown): Promise<{ ok: boolean; error?: string }> {
  const res = await apiFetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => null);
  if (res.ok && json?.ok !== false) return { ok: true };
  return { ok: false, error: json?.error ?? json?.message ?? `Error ${res.status}` };
}

/**
 * Ejecuta una acción que el usuario ya confirmó. Usa los mismos endpoints que
 * los botones de la app, con la sesión y el token CSRF del usuario: si no tiene
 * permiso, el servidor la rechaza igual que siempre.
 */
export async function runProposal(p: ChatProposal): Promise<ProposalResult> {
  try {
    switch (p.kind) {
      case "cart.add": {
        await cartApi.addItem(p.productId, null, p.quantity);
        return { ok: true, message: `Listo, agregué ${p.productName} a tu carrito.`, next: { label: "Ver carrito", href: "/cart" } };
      }
      case "cart.remove": {
        const { cart } = await cartApi.get();
        const items = cart.items.filter((i) => i.productId === p.productId);
        if (!items.length) return { ok: false, message: `${p.productName} no está en tu carrito.` };
        for (const i of items) await cartApi.removeItem(i.id);
        return { ok: true, message: `Quité ${p.productName} de tu carrito.`, next: { label: "Ver carrito", href: "/cart" } };
      }
      case "inventory.move": {
        const r = await sellerCall("/api/v1/inventory", "POST", {
          productId: p.productId,
          type: p.type,
          quantity: p.quantity,
          reason: "Registrado con Canelito",
        });
        return r.ok
          ? { ok: true, message: `Registrado en inventario: ${p.productName}.`, next: { label: "Ver inventario", href: "/puesto/inventario" } }
          : { ok: false, message: r.error ?? "No se pudo registrar el movimiento." };
      }
      case "product.price": {
        const r = await sellerCall(`/api/v1/products/${p.productId}`, "PATCH", { price: p.price });
        return r.ok
          ? { ok: true, message: `Precio de ${p.productName} actualizado.` }
          : { ok: false, message: r.error ?? "No se pudo cambiar el precio." };
      }
      case "product.status": {
        const r = await sellerCall(`/api/v1/products/${p.productId}`, "PATCH", { status: p.status });
        return r.ok
          ? { ok: true, message: `${p.productName} ${p.status === "ACTIVE" ? "ya está a la venta" : "quedó desactivado"}.` }
          : { ok: false, message: r.error ?? "No se pudo actualizar el producto." };
      }
      case "order.status": {
        const r = await sellerCall(`/api/v1/orders/${p.orderId}`, "PATCH", { status: p.status });
        return r.ok
          ? { ok: true, message: `Pedido ${p.orderNumber} actualizado.`, next: { label: "Ver pedidos", href: "/puesto/pedidos" } }
          : { ok: false, message: r.error ?? "No se pudo actualizar el pedido." };
      }
      case "pos.prefill": {
        sessionStorage.setItem(POS_PREFILL_KEY, JSON.stringify(p.items));
        window.dispatchEvent(new Event("puestito:pos-prefill"));
        return { ok: true, message: "Ticket listo en Cobrar. Revisa y cobra tú.", next: { label: "Ir a Cobrar", href: "/puesto/cobrar" } };
      }
    }
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "No se pudo completar la acción." };
  }
}

/** Lee (y consume) el ticket que dejó el chat para Cobrar. */
export function takePosPrefill(): PosPrefillItem[] {
  try {
    const raw = sessionStorage.getItem(POS_PREFILL_KEY);
    if (!raw) return [];
    sessionStorage.removeItem(POS_PREFILL_KEY);
    const items = JSON.parse(raw) as PosPrefillItem[];
    return Array.isArray(items) ? items.filter((i) => typeof i.productId === "string" && Number(i.quantity) > 0) : [];
  } catch {
    return [];
  }
}
