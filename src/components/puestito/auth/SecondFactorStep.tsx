"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { ArrowRight } from "lucide-react";
import { decodeFactor, type FactorMessage } from "@/lib/factor-message";

const primary =
  "puestito-focus inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#B75D29] px-5 text-lg font-bold text-white transition hover:bg-[#9A4A20] disabled:opacity-60";
const link = "puestito-focus min-h-12 rounded-xl px-2 text-left text-base font-bold text-[#8A4219] underline underline-offset-4";

/** Segundo paso al entrar: los 6 números de la app, o un código de respaldo si se perdió el celular. */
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
  const [code, setCode] = useState("");
  const [backup, setBackup] = useState(false);
  const [error, setError] = useState<string | null>(first.status === "error" ? first.message : null);
  const [busy, setBusy] = useState(false);

  async function attempt(value: string) {
    setBusy(true);
    setError(null);
    const res = await signIn("puestito", { email, password, code: value, redirect: false }).catch(() => null);
    if (res?.ok && !res.error) return onDone(); // sigue "ocupado" mientras cambia de pantalla
    setBusy(false);
    setCode("");
    const f = decodeFactor(res?.error);
    setError(f?.status === "error" ? f.message : res ? "No pudimos entrar. Vuelve e intenta de nuevo." : "Sin conexión. Revisa tu internet e intenta de nuevo.");
  }

  const ready = backup ? code.replace(/[^A-Za-z0-9]/g, "").length === 10 : code.length === 6;
  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready && !busy) void attempt(code);
      }}
    >
      <p className="text-lg text-[#3D392F]">
        {backup ? "Escribe uno de los códigos de respaldo que guardaste. Cada uno sirve una vez." : "Abre tu app de códigos y escribe los 6 números de Puestito."}
      </p>
      <label className="block text-base font-bold text-[#302D24]">
        {backup ? "Código de respaldo" : "Código de seguridad"}
        <input
          key={backup ? "backup" : "code"}
          autoFocus
          value={code}
          onChange={(e) => {
            if (backup) return setCode(e.target.value.slice(0, 14));
            const v = e.target.value.replace(/\D/g, "").slice(0, 6);
            setCode(v);
            if (v.length === 6 && code.length < 6 && !busy) void attempt(v);
          }}
          inputMode={backup ? "text" : "numeric"}
          autoComplete={backup ? "off" : "one-time-code"}
          spellCheck={false}
          name="code"
          placeholder={backup ? "ABCDE-FGH23" : undefined}
          aria-invalid={!!error}
          aria-describedby={error ? "factor-error" : undefined}
          className={`mt-2 min-h-16 w-full rounded-2xl border-2 border-[#302D24]/30 bg-white px-4 text-center font-extrabold text-[#302D24] outline-none placeholder:text-[#6E675A]/50 focus:border-[#B75D29] focus:ring-4 focus:ring-[#B75D29]/20 ${backup ? "text-2xl uppercase tracking-wider" : "text-3xl tabular-nums tracking-[0.35em]"}`}
        />
      </label>
      {error && (
        <p id="factor-error" role="alert" className="rounded-2xl bg-[#FBEAEA] px-4 py-3 text-base font-semibold text-[#7A1F1F]">
          {error}
        </p>
      )}
      <button type="submit" disabled={busy || !ready} className={primary}>
        {busy ? "Revisando…" : "Entrar"}
        {!busy && <ArrowRight size={20} aria-hidden />}
      </button>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" onClick={onBack} disabled={busy} className={link}>
          Volver
        </button>
        <button
          type="button"
          disabled={busy}
          className={link}
          onClick={() => {
            setBackup((b) => !b);
            setCode("");
            setError(null);
          }}
        >
          {backup ? "Usar mi app de códigos" : "No tengo mi celular"}
        </button>
      </div>
    </form>
  );
}
