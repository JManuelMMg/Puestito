"use client";

/**
 * Cliente REST del carrito para el storefront web.
 * Usa cookie `sf_guest` como x-guest-token cuando no hay sesión.
 */

const GUEST_COOKIE = "sf_guest";

export function getGuestToken(): string {
  if (typeof document === "undefined") return "";
  const m = document.cookie.match(new RegExp(`(?:^|; )${GUEST_COOKIE}=([^;]*)`));
  if (m) return decodeURIComponent(m[1]);
  const token = crypto.randomUUID();
  document.cookie = `${GUEST_COOKIE}=${encodeURIComponent(token)}; path=/; max-age=${60 * 60 * 24 * 365}; SameSite=Lax`;
  return token;
}

async function storeFetch(path: string, init?: RequestInit) {
  const headers: Record<string, string> = {
    "content-type": "application/json",
    "x-guest-token": getGuestToken(),
    ...(init?.headers as Record<string, string> | undefined),
  };
  const res = await fetch(`/api/v1/store${path}`, { ...init, headers, credentials: "include" });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.ok) {
    throw new Error(json?.error ?? `Error ${res.status}`);
  }
  return json.data;
}

export type CartItem = {
  id: string;
  productId: string;
  variantId: string | null;
  name: string;
  imageUrl: string | null;
  variantName: string | null;
  unitPrice: number;
  quantity: number;
  total: number;
  inStock: boolean;
  stock: number | null;
  stall: { id: string; number: string; name: string };
};

export type CartData = {
  id: string;
  couponCode: string | null;
  items: CartItem[];
  subtotal: number;
  itemCount: number;
};

export const cartApi = {
  get: () => storeFetch("/cart") as Promise<{ cart: CartData }>,
  addItem: (productId: string, variantId?: string | null, quantity = 1) =>
    storeFetch("/cart/items", {
      method: "POST",
      body: JSON.stringify({ productId, variantId, quantity }),
    }) as Promise<{ item: { id: string }; cart: CartData }>,
  updateItem: (id: string, quantity: number) =>
    storeFetch(`/cart/items/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ quantity }),
    }) as Promise<{ cart: CartData }>,
  removeItem: (id: string) =>
    storeFetch(`/cart/items/${id}`, { method: "DELETE" }) as Promise<{ cart: CartData }>,
  applyCoupon: (code: string) =>
    storeFetch("/cart/coupon", { method: "POST", body: JSON.stringify({ code }) }) as Promise<unknown>,
  removeCoupon: () =>
    storeFetch("/cart/coupon", { method: "DELETE" }) as Promise<unknown>,
};
