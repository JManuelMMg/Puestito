"use client";

import { ReactNode } from "react";
import clsx from "clsx";

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={clsx("bg-white rounded-2xl border border-[#E4E9E6] shadow-[0_1px_2px_rgba(23,34,28,0.04),0_4px_16px_rgba(23,34,28,0.04)]", className)}>
      {children}
    </div>
  );
}

export function Stat({ label, value, hint, accent }: { label: string; value: string; hint?: string; accent?: boolean }) {
  return (
    <Card className={clsx("p-4", accent && "bg-[#168653] text-white border-transparent")}>
      <p className={clsx("text-xs font-medium", accent ? "text-white/80" : "text-[#68756D]")}>{label}</p>
      <p className={clsx("text-2xl font-bold mt-1 tnum tracking-tight", accent ? "text-white" : "text-[#17221C]")}>{value}</p>
      {hint && <p className={clsx("text-xs mt-1", accent ? "text-white/70" : "text-[#68756D]")}>{hint}</p>}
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
    primary: "bg-[#168653] text-white hover:bg-[#105C3B] shadow-[0_2px_8px_rgba(22,134,83,0.25)]",
    accent: "bg-[#F2B544] text-[#17221C] hover:brightness-95 shadow-[0_2px_8px_rgba(242,181,68,0.3)]",
    ghost: "bg-transparent text-[#17221C] border border-[#E4E9E6] hover:bg-[#E8F5EE] hover:border-[#168653]/40",
    danger: "bg-[#D94B4B] text-white hover:bg-[#B93A3A]",
  }[variant];
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={clsx(
        "puestito-touch puestito-focus inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition-[transform,background-color,border-color,box-shadow] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] active:scale-[0.97] disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100",
        styles, className,
      )}
    >
      {children}
    </button>
  );
}

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "green" | "yellow" | "red" | "blue" }) {
  const tones = {
    neutral: "bg-[#F0F3F1] text-[#68756D]",
    green: "bg-[#E8F5EE] text-[#105C3B]",
    yellow: "bg-[#FDF3DC] text-[#8A6410]",
    red: "bg-[#FBEAEA] text-[#B93A3A]",
    blue: "bg-[#E8F0FD] text-[#2B5CB8]",
  }[tone];
  return <span className={clsx("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium", tones)}>{children}</span>;
}

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 mb-6">
      <div className="min-w-0">
        <h1 className="text-xl font-bold text-[#17221C] tracking-tight">{title}</h1>
        {subtitle && <p className="text-sm text-[#68756D] mt-0.5">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function Spinner({ label = "Cargando…" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-10 text-[#68756D]" role="status" aria-live="polite">
      <div className="h-5 w-5 animate-spin rounded-full border-2 border-[#168653] border-t-transparent" />
      {label}
    </div>
  );
}

export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="text-center py-10 text-[#68756D]">
      <p className="font-medium text-[#17221C]">{title}</p>
      {hint && <p className="text-sm mt-1">{hint}</p>}
    </div>
  );
}

export const fmtMXN = (v: string | number | null | undefined) =>
  `$${Number(v ?? 0).toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="block text-xs font-semibold text-[#68756D] mb-1">{label}</span>
      {children}
    </label>
  );
}

export const inputCls =
  "w-full rounded-xl border border-[#E4E9E6] bg-white px-3 py-2.5 text-sm text-[#17221C] placeholder:text-[#68756D]/60 transition-[border-color,box-shadow] focus:outline-none focus:ring-2 focus:ring-[#168653]/30 focus:border-[#168653]";
