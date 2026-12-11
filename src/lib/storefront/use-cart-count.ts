"use client";

import { useEffect, useState } from "react";
import { cartApi } from "@/lib/storefront/cart-client";

/**
 * Cantidad de items del carrito REST. Se refresca en mount y cuando
 * cambia la ruta (el usuario pudo agregar desde otra página).
 */
export function useCartCount(): number {
  const [count, setCount] = useState(0);

  useEffect(() => {
    let alive = true;
    cartApi
      .get()
      .then((d) => alive && setCount(d.cart.itemCount))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  // Escuchar evento interno para refrescar tras add-to-cart.
  useEffect(() => {
    const handler = () => {
      cartApi.get().then((d) => setCount(d.cart.itemCount)).catch(() => {});
    };
    window.addEventListener("puestito:cart-updated", handler);
    return () => window.removeEventListener("puestito:cart-updated", handler);
  }, []);

  return count;
}
