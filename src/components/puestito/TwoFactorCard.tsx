"use client";

import { useEffect, useState } from "react";
import { QRCode } from "react-qr-code";
import { Check, Copy, ShieldCheck, Smartphone } from "lucide-react";
import { Btn, Card, Field, inputCls } from "@/components/puestito/ui";
import { apiFetch, networkFail, readJson } from "@/lib/fetch";

type Setup = { secret: string; uri: string; backupCodes: string[]; setupToken: string };
type Step = { kind: "idle" } | { kind: "password" } | { kind: "scan"; setup: Setup } | { kind: "codes"; codes: string[] } | { kind: "disable" };

const secondary =
  "puestito-focus inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border-2 border-[#302D24]/20 bg-white px-4 text-base font-bold text-[#302D24]";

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

/** Verificación en dos pasos, opcional: cada administrador o vendedor la activa o la quita en su cuenta. */
export default function TwoFactorCard() {
  const [status, setStatus] = useState<{ enabled: boolean; backupCodesLeft: number } | null>(null);
  const [step, setStep] = useState<Step>({ kind: "idle" });
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    void apiFetch("/api/v1/two-factor").then(readJson, networkFail).then((j) => {
      if (!alive) return;
      if (j.ok) setStatus(j.data);
      else setError(j.error ?? "No se pudo cargar. Recarga la página.");
    });
    return () => {
      alive = false;
    };
  }, []);

  function go(next: Step) {
    setStep(next);
    setValue("");
    setError("");
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !value.trim()) return;
    const body =
      step.kind === "password" ? { action: "start", password: value }
      : step.kind === "scan" ? { action: "confirm", setupToken: step.setup.setupToken, code: value }
      : { action: "disable", code: value };
    setBusy(true);
    setError("");
    const j = await apiFetch("/api/v1/two-factor", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(readJson, networkFail);
    setBusy(false);
    if (!j.ok) {
      if (step.kind !== "password") setValue("");
      return setError(j.error ?? "No se pudo completar. Intenta de nuevo.");
    }
    if (step.kind === "password") return go({ kind: "scan", setup: j.data as Setup });
    if (step.kind === "scan") {
      setStatus({ enabled: true, backupCodesLeft: step.setup.backupCodes.length });
      return go({ kind: "codes", codes: step.setup.backupCodes });
    }
    setStatus({ enabled: false, backupCodesLeft: 0 });
    go({ kind: "idle" });
  }

  const alert = error && (
    <p role="alert" className="rounded-2xl bg-[#FBEAEA] px-4 py-3 text-base font-semibold text-[#7A1F1F]">{error}</p>
  );

  return (
    <Card className="p-5 space-y-3">
      <h2 className="font-bold flex items-center gap-2">
        <ShieldCheck size={18} className="text-[#B75D29]" aria-hidden /> Verificación en dos pasos
      </h2>

      {step.kind === "idle" && (
        <>
          <p className="text-base text-[#3D392F]">
            {status?.enabled
              ? `Al entrar te pedimos tu contraseña y un código de tu app. Te ${status.backupCodesLeft === 1 ? "queda 1 código" : `quedan ${status.backupCodesLeft} códigos`} de respaldo.`
              : "Opcional. Además de tu contraseña, te pediremos un código de una app gratuita como Google Authenticator. Así nadie entra aunque sepa tu contraseña."}
          </p>
          {status?.enabled && <p className="text-base font-medium text-emerald-700">Activada</p>}
          {alert}
          {status && (
            <Btn variant={status.enabled ? "ghost" : undefined} onClick={() => go({ kind: status.enabled ? "disable" : "password" })}>
              {status.enabled ? "Desactivar" : "Activar"}
            </Btn>
          )}
        </>
      )}

      {step.kind === "codes" && (
        <>
          <p className="text-base text-[#3D392F]">
            <strong>Listo, ya está activada.</strong> Guarda estos códigos de respaldo: si pierdes tu celular, cada uno te deja entrar una vez. No los volveremos a mostrar.
          </p>
          <ul className="grid grid-cols-2 gap-2 rounded-2xl border-2 border-[#302D24]/15 bg-white p-4 text-center font-mono text-base font-bold">
            {step.codes.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            <CopyButton text={`Códigos de respaldo de Puestito\n${step.codes.join("\n")}`} label="Copiar códigos" />
            <Btn onClick={() => go({ kind: "idle" })}>Ya los guardé</Btn>
          </div>
        </>
      )}

      {(step.kind === "password" || step.kind === "scan" || step.kind === "disable") && (
        <form className="space-y-4" onSubmit={submit}>
          {step.kind === "scan" && (
            <ol className="list-decimal space-y-3 pl-5 text-base text-[#3D392F] marker:font-bold marker:text-[#B75D29]">
              <li>Instala una app de códigos, como <strong>Google Authenticator</strong>.</li>
              <li>
                Escanea este código con la app:
                <div className="mt-2 w-fit rounded-2xl border border-[#302D24]/10 bg-white p-4">
                  <QRCode value={step.setup.uri} size={176} aria-label="QR para registrar Puestito en tu app de códigos" />
                </div>
                <p className="mt-3">¿Estás en ese mismo celular? Ábrela directo o pega la clave:</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <a href={step.setup.uri} className={`${secondary} md:hidden`}>
                    <Smartphone size={18} aria-hidden /> Abrir mi app
                  </a>
                  <CopyButton text={step.setup.secret} label="Copiar clave" />
                </div>
                <p className="mt-2 break-words font-mono text-sm" data-secret>{step.setup.secret.match(/.{1,4}/g)?.join(" ")}</p>
              </li>
              <li>Escribe los 6 números que te muestra.</li>
            </ol>
          )}
          {step.kind === "password" ? (
            <Field label="Confirma tu contraseña">
              <input className={inputCls} type="password" autoComplete="current-password" autoFocus required value={value} onChange={(e) => setValue(e.target.value)} />
            </Field>
          ) : (
            <Field label={step.kind === "scan" ? "Código de 6 números" : "Para quitarla, escribe un código de tu app o uno de respaldo"}>
              <input
                className={inputCls}
                inputMode={step.kind === "scan" ? "numeric" : "text"}
                autoComplete="one-time-code"
                spellCheck={false}
                autoFocus={step.kind === "disable"}
                required
                minLength={6}
                maxLength={14}
                value={value}
                onChange={(e) => setValue(e.target.value)}
              />
            </Field>
          )}
          {alert}
          <div className="flex flex-wrap gap-2">
            <Btn type="submit" disabled={busy}>
              {busy ? "Revisando…" : step.kind === "password" ? "Continuar" : step.kind === "scan" ? "Activar" : "Desactivar"}
            </Btn>
            <Btn variant="ghost" disabled={busy} onClick={() => go({ kind: "idle" })}>Cancelar</Btn>
          </div>
        </form>
      )}
    </Card>
  );
}
