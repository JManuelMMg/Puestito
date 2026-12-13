"use client";

import ErrorScreen, { type ErrorScreenProps } from "@/components/puestito/ErrorScreen";

/** Error en la tienda pública. */
export default function Error(props: Pick<ErrorScreenProps, "error" | "retry" | "reset">) {
  return <ErrorScreen {...props} homeHref="/mercados" homeLabel="Ver mercados" />;
}
