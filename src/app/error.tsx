"use client";

import ErrorScreen, { type ErrorScreenProps } from "@/components/puestito/ErrorScreen";

/** Respaldo para cualquier otra sección. */
export default function Error(props: Pick<ErrorScreenProps, "error" | "retry" | "reset">) {
  return <ErrorScreen {...props} fullScreen />;
}
