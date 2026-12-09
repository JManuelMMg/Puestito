import { ReactNode } from "react";
import { NextAuthProvider } from "./NextAuthProvider";

export function GlobalProviders({ children }: { children: ReactNode }) {
  return <NextAuthProvider>{children}</NextAuthProvider>;
}
