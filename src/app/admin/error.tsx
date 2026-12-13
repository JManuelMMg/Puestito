"use client";

import ErrorScreen, { type ErrorScreenProps } from "@/components/puestito/ErrorScreen";

/** Error en el panel de administración. */
export default function Error(props: Pick<ErrorScreenProps, "error" | "retry" | "reset">) {
  return <ErrorScreen {...props} homeHref="/admin" homeLabel="Ir al panel" />;
}
