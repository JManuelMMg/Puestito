import { ReactNode } from "react";
import { ThemeProvider } from "./ThemeProvider";
import { ToastProvider } from "./ToastProvider";
import { NextAuthProvider } from "./NextAuthProvider";

export function GlobalProviders({ children }: { children: ReactNode }) {
  return (
    <NextAuthProvider>
      <ThemeProvider>
        <ToastProvider>
          {children}
        </ToastProvider>
      </ThemeProvider>
    </NextAuthProvider>
  );
} 