"use client";

import ErrorScreen, { type ErrorScreenProps } from "@/components/puestito/ErrorScreen";

/** Error en el panel del vendedor: vuelve al inicio del puesto, no a la tienda. */
export default function Error(props: Pick<ErrorScreenProps, "error" | "retry" | "reset">) {
  return <ErrorScreen {...props} homeHref="/puesto" homeLabel="Ir al inicio de mi puesto" />;
}
