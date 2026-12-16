"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { QRCode } from "react-qr-code";
import { ArrowRight, Check, Copy, Smartphone } from "lucide-react";
import { decodeFactor, type FactorMessage } from "@/lib/factor-message";

const primary =
  "puestito-focus inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#B75D29] px-5 text-lg font-bold text-white transition hover:bg-[#9A4A20] disabled:opacity-60";
const secondary =
  "puestito-focus inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#302D24]/20 bg-white px-4 text-base font-bold text-[#302D24]";
const link = "puestito-focus min-h-12 rounded-xl px-2 text-left text-base font-bold text-[#8A4219] underline underline-offset-4";

function CopyButton({ text, label }: { text: string; label: string }) {
  const [state, setState] = useState<"idle" | "ok" | "fail">("idle");
  return (
    <button
      type="button"
      className={secondary}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setState("ok");
        } catch {
          setState("fail");
        }
      }}
    >
      {state === "ok" ? <Check size={18} aria-hidden /> : <Copy size={18} aria-hidden />}
      {state === "ok" ? "Copiado" : state === "fail" ? "No se pudo copiar; anótalo" : label}
    </button>
  );
}

/**
 * Segundo paso al entrar. La primera vez: registrar la app de códigos (QR) y guardar los códigos de
 * respaldo. Después: escribir los 6 números, o un código de respaldo si se perdió el celular.
 */
export default function SecondFactorStep({
  email,
  password,
  first,
  onDone,
  onBack,
  backLabel = "Volver",
}: {
  email: string;
  password: string;
  first: FactorMessage;
  onDone: () => void;
  onBack: () => void;
  backLabel?: string;
}) {
  const [setup, setSetup] = useState(first.status === "setup" ? first : null);
  const [code, setCode] = useState("");
  const [backup, setBackup] = useState(false);
  const [error, setError] = useState<string | null>(first.status === "error" ? first.message : null);
  const [busy, setBusy] = useState(false);
  const [saveCodes, setSaveCodes] = useState<string[] | null>(null);

  async function attempt(value: string) {
    setBusy(true);
    setError(null);
    const res = await signIn("puestito", { email, password, code: value, ...(setup ? { setupToken: setup.setupToken } : {}), redirect: false }).catch(() => null);
    if (res?.ok && !res.error) {
      if (!setup) return onDone(); // sigue "ocupado" mientras cambia de pantalla
      setBusy(false);
      return setSaveCodes(setup.backupCodes);
    }
    setBusy(false);
    setCode("");
    const f = decodeFactor(res?.error);
    if (f?.status === "setup") {
      setSetup(f);
      return setError(f.message ?? null);
    }
    setError(f?.status === "error" ? f.message : res ? "No pudimos entrar. Vuelve e intenta de nuevo." : "Sin conexión. Revisa tu internet e intenta de nuevo.");
  }

  if (saveCodes) {
    return (
      <div className="space-y-5">
        <p className="text-lg text-[#3D392F]">
          <strong className="text-[#302D24]">Listo, tu cuenta quedó protegida.</strong> Guarda estos códigos de respaldo: si pierdes tu celular, cada uno te deja entrar una vez. No los volveremos a mostrar.
        </p>
        <ul className="grid grid-cols-2 gap-2 rounded-2xl border-2 border-[#302D24]/15 bg-white p-4 text-center font-mono text-base font-bold text-[#302D24]">
          {saveCodes.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
        <CopyButton text={`Códigos de respaldo de Puestito (${email})\n${saveCodes.join("\n")}`} label="Copiar códigos" />
        <button
          type="button"
          className={primary}
          disabled={busy}
          onClick={() => {
            setBusy(true);
            onDone();
          }}
        >
          {busy ? "Entrando…" : "Ya los guardé, entrar"}
          {!busy && <ArrowRight size={20} aria-hidden />}
        </button>
      </div>
    );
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
      {setup ? (
        <ol className="list-decimal space-y-4 pl-6 text-lg text-[#3D392F] marker:font-bold marker:text-[#B75D29]">
          <li>
            Instala una app de códigos, como <strong>Google Authenticator</strong>. Es gratis.
          </li>
          <li>
            Agrega tu cuenta de Puestito escaneando este código con la app:
            <div className="mt-3 w-fit rounded-2xl bg-white p-4">
              <QRCode value={setup.uri} size={176} aria-label="QR para registrar Puestito en tu app de códigos" />
            </div>
            <p className="mt-3 text-base">¿Estás en ese mismo celular? Ábrela directo o pega la clave:</p>
            <div className="mt-2 space-y-2">
              <a href={setup.uri} className={`${secondary} md:hidden`}>
                <Smartphone size={18} aria-hidden /> Abrir mi app de códigos
              </a>
              <CopyButton key={setup.secret} text={setup.secret} label="Copiar clave" />
              <p className="break-words font-mono text-sm text-[#302D24]">{setup.secret.match(/.{1,4}/g)?.join(" ")}</p>
            </div>
          </li>
          <li>Escribe los 6 números que te muestra.</li>
        </ol>
      ) : (
        <p className="text-lg text-[#3D392F]">
          {backup ? "Escribe uno de los códigos de respaldo que guardaste. Cada uno sirve una vez." : "Abre tu app de códigos y escribe los 6 números de Puestito."}
        </p>
      )}
      <label className="block text-base font-bold text-[#302D24]">
        {backup ? "Código de respaldo" : "Código de seguridad"}
        <input
          key={backup ? "backup" : "code"}
          autoFocus={!setup}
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
        {busy ? "Revisando…" : setup ? "Activar y entrar" : "Entrar"}
        {!busy && <ArrowRight size={20} aria-hidden />}
      </button>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" onClick={onBack} disabled={busy} className={link}>
          {backLabel}
        </button>
        {!setup && (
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
        )}
      </div>
    </form>
  );
}
