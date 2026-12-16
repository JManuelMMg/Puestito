"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { ArrowRight } from "lucide-react";
import { decodeFactor, type FactorMessage } from "@/lib/factor-message";
import { AuthField, authInputCls } from "./StallPanel";
import SmsCodeForm from "./SmsCodeForm";

/** Segundo paso del login: registrar el celular (solo la primera vez, si no hay uno) y escribir el código. */
export default function SecondFactorStep({
  email,
  password,
  first,
  onDone,
  onBack,
}: {
  email: string;
  password: string;
  first: FactorMessage;
  onDone: () => void;
  onBack: () => void;
}) {
  const [sent, setSent] = useState(first.status === "sent" ? first : null);
  const [phone, setPhone] = useState("");
  const [error, setError] = useState<string | null>(first.status === "error" ? first.message : null);
  const [busy, setBusy] = useState(false);

  async function attempt(extra: { code?: string; challengeId?: string }) {
    setBusy(true);
    setError(null);
    const res = await signIn("puestito", { email, password, ...(phone ? { phone } : {}), ...extra, redirect: false }).catch(() => null);
    if (res?.ok && !res.error) return onDone(); // sigue "ocupado" mientras cambia de pantalla
    setBusy(false);
    const f = decodeFactor(res?.error);
    if (f?.status === "sent") return setSent(f);
    if (f?.status === "phone") {
      setSent(null);
      return setError(f.message ?? null);
    }
    setError(f?.message ?? (res ? "No pudimos entrar. Vuelve e intenta de nuevo." : "Sin conexión. Revisa tu internet e intenta de nuevo."));
  }

  if (sent) {
    return (
      <SmsCodeForm
        hint={sent.hint}
        busy={busy}
        error={error}
        onCode={(code) => void attempt({ code, challengeId: sent.challengeId })}
        onResend={() => void attempt({})}
        onBack={onBack}
      />
    );
  }

  // El SMS no salió para un número ya registrado: no hay nada que escribir, solo reintentar.
  const askPhone = first.status === "phone";
  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        void attempt({});
      }}
    >
      {askPhone && (
        <>
          <p className="text-lg text-[#3D392F]">
            Para proteger tu cuenta, registra tu celular. Cada vez que entres te mandaremos ahí un código por SMS.
          </p>
          <AuthField label="Tu celular (10 números)">
            <input
              className={authInputCls}
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              autoFocus
              required
              maxLength={18}
              placeholder="55 1234 5678"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              aria-invalid={!!error}
            />
          </AuthField>
        </>
      )}
      {error && (
        <p role="alert" className="rounded-2xl bg-[#FBEAEA] px-4 py-3 text-base font-semibold text-[#7A1F1F]">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={busy}
        className="puestito-focus inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#B75D29] px-5 text-lg font-bold text-white transition hover:bg-[#9A4A20] disabled:opacity-60"
      >
        {busy ? "Enviando…" : askPhone ? "Mandarme el código" : "Intentar de nuevo"}
        {!busy && <ArrowRight size={20} aria-hidden />}
      </button>
      <button type="button" onClick={onBack} disabled={busy} className="puestito-focus min-h-12 rounded-xl px-2 text-base font-bold text-[#8A4219] underline underline-offset-4">
        Volver
      </button>
    </form>
  );
}
