"use client";

import { ReactNode } from "react";
import clsx from "clsx";

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={clsx("bg-white rounded-2xl border border-[#e7ded0] shadow-sm", className)}>
      {children}
    </div>
  );
}

export function Stat({ label, value, hint, accent }: { label: string; value: string; hint?: string; accent?: boolean }) {
  return (
    <Card className={clsx("p-4", accent && "bg-[#159B67] text-white border-transparent")}>
      <p className={clsx("text-xs font-medium", accent ? "text-white/80" : "text-stone-500")}>{label}</p>
      <p className={clsx("text-2xl font-bold mt-1", accent ? "text-white" : "text-[#202923]")}>{value}</p>
      {hint && <p className={clsx("text-xs mt-1", accent ? "text-white/70" : "text-stone-400")}>{hint}</p>}
    </Card>
  );
}

export function Btn({
  children, onClick, variant = "primary", className, disabled, type = "button",
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: "primary" | "accent" | "ghost" | "danger";
  className?: string;
  disabled?: boolean;
  type?: "button" | "submit";
}) {
  const styles = {
    primary: "bg-[#159B67] text-white hover:bg-[#116149]",
    accent: "bg-[#F5BD45] text-[#202923] hover:brightness-95",
    ghost: "bg-transparent text-[#202923] border border-[#e7ded0] hover:bg-stone-50",
    danger: "bg-red-600 text-white hover:bg-red-700",
  }[variant];
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={clsx(
        "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition disabled:opacity-50 disabled:cursor-not-allowed",
        styles, className,
      )}
    >
      {children}
    </button>
  );
}

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "green" | "yellow" | "red" | "blue" }) {
  const tones = {
    neutral: "bg-stone-100 text-stone-600",
    green: "bg-emerald-100 text-emerald-700",
    yellow: "bg-amber-100 text-amber-700",
    red: "bg-red-100 text-red-700",
    blue: "bg-sky-100 text-sky-700",
  }[tone];
  return <span className={clsx("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium", tones)}>{children}</span>;
}

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 mb-6">
      <div>
        <h1 className="text-xl font-bold text-[#202923]">{title}</h1>
        {subtitle && <p className="text-sm text-stone-500 mt-0.5">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function Spinner({ label = "Cargando…" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-10 text-stone-500">
      <div className="h-5 w-5 animate-spin rounded-full border-2 border-[#159B67] border-t-transparent" />
      {label}
    </div>
  );
}

export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="text-center py-10 text-stone-400">
      <p className="font-medium text-stone-500">{title}</p>
      {hint && <p className="text-sm mt-1">{hint}</p>}
    </div>
  );
}

export const fmtMXN = (v: string | number | null | undefined) =>
  `$${Number(v ?? 0).toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="block text-xs font-semibold text-stone-600 mb-1">{label}</span>
      {children}
    </label>
  );
}

export const inputCls =
  "w-full rounded-xl border border-[#e7ded0] bg-white px-3 py-2.5 text-sm text-[#202923] placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#159B67]/40";
