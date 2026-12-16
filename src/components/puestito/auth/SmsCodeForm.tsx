"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, MessageSquareText } from "lucide-react";

const RESEND_S = 30;

export interface SmsCodeFormProps {
  /** Final del celular, ya enmascarado: "•• •••• 1234". */
  hint: string;
  busy: boolean;
  error?: string | null;
  submitLabel?: string;
  onCode: (code: string) => void;
  onResend: () => void;
  onBack: () => void;
  backLabel?: string;
}

/** Captura del código de 6 números que llega por SMS. El teléfono lo puede sugerir solo (one-time-code). */
export default function SmsCodeForm({ hint, busy, error, submitLabel = "Entrar", onCode, onResend, onBack, backLabel = "Volver" }: SmsCodeFormProps) {
  const [code, setCode] = useState("");
  const [wait, setWait] = useState(RESEND_S);
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    ref.current?.focus();
  }, []);
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const link = "puestito-focus min-h-12 rounded-xl px-2 text-base font-bold text-[#8A4219] underline underline-offset-4 disabled:text-[#6E675A] disabled:no-underline";

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (code.length === 6 && !busy) onCode(code);
      }}
    >
      <p className="flex items-start gap-3 text-lg text-[#3D392F]">
        <MessageSquareText size={22} className="mt-0.5 shrink-0 text-[#B75D29]" aria-hidden />
        <span>
          Te mandamos un SMS con un código de 6 números al celular <strong className="whitespace-nowrap text-[#302D24]">{hint}</strong>.
        </span>
      </p>
      <label className="block text-base font-bold text-[#302D24]">
        Código de seguridad
        <input
          ref={ref}
          value={code}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, "").slice(0, 6);
            setCode(v);
            if (v.length === 6 && code.length < 6 && !busy) onCode(v);
          }}
          inputMode="numeric"
          autoComplete="one-time-code"
          name="code"
          aria-invalid={!!error}
          aria-describedby={error ? "sms-error" : undefined}
          className="mt-2 min-h-16 w-full rounded-2xl border-2 border-[#302D24]/30 bg-white px-4 text-center text-3xl font-extrabold tabular-nums tracking-[0.35em] text-[#302D24] outline-none focus:border-[#B75D29] focus:ring-4 focus:ring-[#B75D29]/20"
        />
      </label>
      {error && (
        <p id="sms-error" role="alert" className="rounded-2xl bg-[#FBEAEA] px-4 py-3 text-base font-semibold text-[#7A1F1F]">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={busy || code.length !== 6}
        className="puestito-focus inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#B75D29] px-5 text-lg font-bold text-white transition hover:bg-[#9A4A20] disabled:opacity-60"
      >
        {busy ? "Revisando…" : submitLabel}
        {!busy && <ArrowRight size={20} aria-hidden />}
      </button>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" onClick={onBack} disabled={busy} className={link}>
          {backLabel}
        </button>
        <button
          type="button"
          disabled={wait > 0 || busy}
          className={link}
          onClick={() => {
            setWait(RESEND_S);
            setCode("");
            onResend();
          }}
        >
          {wait > 0 ? `Reenviar en ${wait} s` : "Reenviar código"}
        </button>
      </div>
    </form>
  );
}
