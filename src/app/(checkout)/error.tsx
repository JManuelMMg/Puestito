"use client";

import ErrorScreen, { type ErrorScreenProps } from "@/components/puestito/ErrorScreen";

/** Error durante el pago: ofrece reintentar o volver al carrito. */
export default function Error(props: Pick<ErrorScreenProps, "error" | "retry" | "reset">) {
  return <ErrorScreen {...props} homeHref="/cart" homeLabel="Volver a mi pedido" />;
}
