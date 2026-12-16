"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { ArrowLeft, ArrowRight, Eye, EyeOff } from "lucide-react";
import { CanelitoTip } from "@/components/puestito/canelito-tip";
import { track } from "@/lib/analytics";
import SmsCodeForm from "@/components/puestito/auth/SmsCodeForm";
import { normalizeMxPhone } from "@/lib/phone";
import LocationStep, { decodePoint, decodeShape, encodePoint } from "./LocationStep";

interface Market { id: string; name: string; address: string | null; lat: number | null; lng: number | null }

type Field = "name" | "stallName" | "marketId" | "stallNumber" | "location" | "phone" | "email" | "password";

interface StepDef {
  field: Field;
  question: string;
  hint: string;
  optional?: boolean;
  input?: "text" | "tel" | "email" | "password";
  autoComplete?: string;
  validate: (v: string) => string | null;
}

const STEPS: StepDef[] = [
  { field: "name", question: "¿Cómo te llamas?", hint: "Así te saludamos en la app.", input: "text", autoComplete: "name", validate: (v) => (v.trim().length >= 2 ? null : "Escribe tu nombre") },
  { field: "stallName", question: "¿Cómo se llama tu puesto?", hint: "Por ejemplo: Frutas Doña Mary.", input: "text", autoComplete: "organization", validate: (v) => (v.trim().length >= 2 ? null : "Escribe el nombre de tu puesto") },
  { field: "marketId", question: "¿En qué mercado estás?", hint: "Toca tu mercado.", validate: (v) => (v ? null : "Elige tu mercado") },
  { field: "stallNumber", question: "¿Qué número es tu puesto?", hint: "El que está en tu local o tu credencial del mercado.", input: "text", validate: (v) => (/^[\p{L}\p{N} -]{1,12}$/u.test(v.trim()) ? null : "Escribe el número de tu puesto") },
  { field: "location", question: "¿Dónde está tu puesto?", hint: "Así los clientes llegan directo a ti. Te pediremos permiso de ubicación.", optional: true, validate: () => null },
  { field: "phone", question: "¿Tu celular?", hint: "Con él protegemos tu cuenta y te avisamos de pedidos.", input: "tel", autoComplete: "tel", validate: (v) => (normalizeMxPhone(v) ? null : "Escribe tu celular a 10 números") },
  { field: "email", question: "¿Tu correo?", hint: "Con él entras a tu cuenta.", input: "email", autoComplete: "email", validate: (v) => (/^\S+@\S+\.\S+$/.test(v.trim()) ? null : "Revisa tu correo") },
  { field: "password", question: "Crea tu contraseña", hint: "Mínimo 8 letras o números. Luego puedes poner un PIN para abrir más rápido.", input: "password", autoComplete: "new-password", validate: (v) => (v.length >= 8 ? null : "Usa al menos 8 caracteres") },
];

/** Registro del vendedor: un dato por pantalla, barra de progreso y al final su primer cobro de práctica. */
/**
 * Borrador del registro en este teléfono: si se cierra la app, se acaba la pila o se va la
 * señal, el vendedor sigue donde se quedó. La contraseña NUNCA se guarda.
 */
const DRAFT_KEY = "puestito:registro-borrador";
const DRAFT_TTL_MS = 3 * 24 * 3600_000;
type Draft = { v: 1; savedAt: number; i: number; values: Omit<Record<Field, string>, "password"> };

function readDraft(): Draft | null {
  try {
    const d = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "null") as Draft | null;
    if (!d || d.v !== 1 || Date.now() - d.savedAt > DRAFT_TTL_MS) return null;
    return d;
  } catch {
    return null;
  }
}
function clearDraft() {
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    /* almacenamiento no disponible */
  }
}

export default function OnboardingWizard({ markets }: { markets: Market[] }) {
  const router = useRouter();
  const [i, setI] = useState(0);
  const [values, setValues] = useState<Record<Field, string>>({ name: "", stallName: "", marketId: "", stallNumber: "", location: "", phone: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [showPass, setShowPass] = useState(false);
  // Código por SMS que confirma el celular antes de crear la cuenta.
  const [sms, setSms] = useState<{ challengeId: string; hint: string } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const step = STEPS[i];
  const firstName = values.name.trim().split(/\s+/)[0];

  const [resumed, setResumed] = useState(false);
  const draftReady = useRef(false);

  useEffect(() => {
    track("onboarding_started");
    const d = readDraft();
    if (d && Object.values(d.values).some(Boolean)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restaurar el borrador una sola vez al montar
      setValues((cur) => ({ ...cur, ...d.values, password: "" }));
      setI(Math.min(Math.max(0, d.i), STEPS.length - 1));
      setResumed(true);
    }
    draftReady.current = true;
  }, []);

  useEffect(() => {
    if (!draftReady.current) return;
    const { password: _password, ...rest } = values;
    if (!Object.values(rest).some(Boolean)) return;
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ v: 1, savedAt: Date.now(), i, values: rest } satisfies Draft));
    } catch {
      /* almacenamiento lleno o bloqueado: el registro sigue funcionando sin borrador */
    }
  }, [values, i]);

  function startOver() {
    clearDraft();
    setValues({ name: "", stallName: "", marketId: "", stallNumber: "", location: "", phone: "", email: "", password: "" });
    setI(0);
    setResumed(false);
    setError("");
  }
  useEffect(() => {
    inputRef.current?.focus();
  }, [i]);

  function set(v: string) {
    setError("");
    setValues((cur) => ({ ...cur, [step.field]: v }));
  }

  async function next(value = values[step.field]) {
    const problem = step.validate(value);
    if (problem) {
      setError(problem);
      return;
    }
    track("onboarding_step_completed", { step: step.field, index: i + 1 });
    if (i < STEPS.length - 1) {
      setI(i + 1);
      return;
    }
    await submit();
  }

  async function submit(code?: string, resend = false) {
    setBusy(true);
    setError("");
    const body = {
      name: values.name.trim(),
      stallName: values.stallName.trim(),
      marketId: values.marketId,
      stallNumber: values.stallNumber.trim(),
      ...(decodePoint(values.location) ? { latitude: decodePoint(values.location)!.lat, longitude: decodePoint(values.location)!.lng } : {}),
      ...(decodeShape(values.location) ? { space: decodeShape(values.location)! } : {}),
      phone: normalizeMxPhone(values.phone) ?? undefined,
      email: values.email.trim(),
      password: values.password,
      ...(sms && !resend ? { challengeId: sms.challengeId, code } : {}),
    };
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setBusy(false);
      setError("No tienes internet en este momento. Tus datos siguen aquí: conéctate y toca «Abrir mi puesto» otra vez.");
      return;
    }
    // Si la red se queda colgada, no dejamos a la persona esperando para siempre.
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 30_000);
    let res: Response | null = null;
    let failure: "network" | "timeout" | null = null;
    try {
      res = await fetch("/api/v1/onboarding", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: ctrl.signal });
    } catch (e) {
      failure = e instanceof DOMException && e.name === "AbortError" ? "timeout" : "network";
    } finally {
      clearTimeout(timer);
    }
    const json: { ok?: boolean; error?: string; codeRequired?: boolean; challengeId?: string; hint?: string; phoneInvalid?: boolean } | null = res ? await res.json().catch(() => null) : null;
    if (!res || !json?.ok) {
      setBusy(false);
      if (json?.codeRequired && json.challengeId && json.hint) {
        setSms({ challengeId: json.challengeId, hint: json.hint });
        return;
      }
      // Un dato por corregir (no el código): se vuelve a las preguntas.
      if (res && json && !json.codeRequired && res.status < 500) setSms(null);
      if (json?.phoneInvalid) setI(STEPS.findIndex((s) => s.field === "phone"));
      const msg =
        json?.error ??
        (failure === "timeout"
          ? "Puestito está tardando en responder. Tus datos siguen aquí: toca «Abrir mi puesto» otra vez."
          : failure === "network"
            ? "No pudimos conectar con Puestito. Revisa tu internet y toca «Abrir mi puesto» otra vez."
            : "Algo falló de nuestro lado y no se guardó tu cuenta. Intenta de nuevo en un momento.");
      setError(msg);
      track("onboarding_failed", { status: res?.status ?? 0, reason: failure ?? "server" });
      if (res?.status === 409 && /número/.test(msg)) setI(STEPS.findIndex((s) => s.field === "stallNumber"));
      if (res?.status === 422 && /ubicación|mercado/.test(msg)) setI(STEPS.findIndex((s) => s.field === "location"));
      if (res?.status === 409 && /correo/.test(msg)) setI(STEPS.findIndex((s) => s.field === "email"));
      return;
    }
    clearDraft(); // la cuenta ya existe: el borrador ya no sirve
    const login = await signIn("puestito", { email: body.email, password: body.password, ...(sms ? { challengeId: sms.challengeId } : {}), redirect: false }).catch(() => null);
    if (!login?.ok) {
      // La cuenta sí quedó creada; solo falló entrar automáticamente.
      setBusy(false);
      setError("¡Tu puesto ya quedó creado! No pudimos abrir tu sesión solos; te llevamos a entrar con tu correo y contraseña.");
      setTimeout(() => router.push("/puesto/login"), 2500);
      return;
    }
    track("onboarding_completed");
    router.push("/puesto/primer-cobro");
    router.refresh();
  }

  const progress = Math.round(((i + 1) / STEPS.length) * 100);

  return (
    <div className="flex min-h-[100dvh] flex-col bg-[#F7F0E4] text-[#302D24]">
      <header className="px-5 pt-4" style={{ paddingTop: "max(1rem, env(safe-area-inset-top))" }}>
        <div className="flex items-center justify-between gap-3">
          {i > 0 ? (
            <button type="button" onClick={() => (sms ? (setSms(null), setError("")) : setI(i - 1))} className="inline-flex min-h-12 items-center gap-1 rounded-full px-2 text-lg font-semibold" aria-label="Paso anterior">
              <ArrowLeft size={22} aria-hidden /> Atrás
            </button>
          ) : (
            <Link href="/puesto/login" className="inline-flex min-h-12 items-center text-lg font-semibold underline underline-offset-4">
              Ya tengo cuenta
            </Link>
          )}
          <span className="text-base font-bold">
            Paso {i + 1} de {STEPS.length}
          </span>
        </div>
        <div className="mt-3 h-3 overflow-hidden rounded-full bg-[#E4D3B3]" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="Avance del registro">
          <div className="h-full rounded-full bg-[#B75D29] transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${progress}%` }} />
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-5 py-6">
        {resumed && (
          <div role="status" className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-[#E4D3B3] bg-white px-4 py-3 text-base font-semibold text-[#302D24]">
            <span>Seguimos donde te quedaste. Tus datos estaban guardados en este teléfono.</span>
            <button type="button" onClick={startOver} className="puestito-focus min-h-12 rounded-xl px-2 font-bold text-[#8A4219] underline underline-offset-4">
              Empezar de nuevo
            </button>
          </div>
        )}
        {i === 0 && (
          <CanelitoTip title="¡Hola! Soy Canelito." sticker="bienvenido" motion="pop">
            En menos de 5 minutos abres tu puesto en Puestito y haces tu primer cobro de práctica.
          </CanelitoTip>
        )}
        <h1 className="mt-6 text-3xl font-extrabold leading-tight">
          {step.field === "stallName" && firstName ? `Mucho gusto, ${firstName}. ` : ""}
          {sms ? "Confirma tu celular" : step.question}
        </h1>
        {!sms && <p className="mt-2 text-lg text-[#3D392F]">{step.hint}</p>}
        {sms && (
          <div className="mt-6">
            <SmsCodeForm
              hint={sms.hint}
              busy={busy}
              error={error}
              submitLabel="Abrir mi puesto"
              backLabel="Cambiar mi celular"
              onCode={(code) => void submit(code)}
              onResend={() => void submit(undefined, true)}
              onBack={() => {
                setSms(null);
                setError("");
                setI(STEPS.findIndex((s) => s.field === "phone"));
              }}
            />
          </div>
        )}

        {!sms && <form
          className="mt-6 flex flex-1 flex-col"
          onSubmit={(e) => {
            e.preventDefault();
            void next();
          }}
        >
          {step.field === "location" ? (
            (() => {
              const m = markets.find((x) => x.id === values.marketId);
              return m ? (
                <LocationStep
                  marketId={m.id}
                  marketName={m.name}
                  market={m.lat != null && m.lng != null ? { lat: m.lat, lng: m.lng } : null}
                  stallNumber={values.stallNumber}
                  value={decodePoint(values.location)}
                  onChange={(p) => set(encodePoint(p, decodeShape(values.location)))}
                  shape={decodeShape(values.location)}
                  onShapeChange={(s, p) => set(encodePoint(p, s))}
                />
              ) : (
                <p className="rounded-2xl bg-white p-4 text-lg">Primero elige tu mercado.</p>
              );
            })()
          ) : step.field === "marketId" ? (
            <div className="space-y-2" role="radiogroup" aria-label="Mercados">
              {markets.length === 0 && <p className="rounded-2xl bg-white p-4 text-lg">Aún no hay mercados registrados. Pide a tu administración que dé de alta tu mercado.</p>}
              {markets.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  role="radio"
                  aria-checked={values.marketId === m.id}
                  onClick={() => {
                    set(m.id);
                    void next(m.id);
                  }}
                  className={`block min-h-16 w-full rounded-2xl border-2 px-4 py-3 text-left ${values.marketId === m.id ? "border-[#B75D29] bg-white" : "border-[#E4D3B3] bg-white/70"}`}
                >
                  <span className="block text-lg font-bold">{m.name}</span>
                  {m.address && <span className="block text-base text-[#3D392F]">{m.address}</span>}
                </button>
              ))}
            </div>
          ) : (
            <div className="relative">
              <label htmlFor="onb-input" className="sr-only">
                {step.question}
              </label>
              <input
                id="onb-input"
                ref={inputRef}
                type={step.input === "password" && showPass ? "text" : step.input}
                inputMode={step.input === "tel" ? "tel" : undefined}
                autoComplete={step.autoComplete}
                value={values[step.field]}
                onChange={(e) => set(e.target.value)}
                aria-invalid={!!error}
                aria-describedby={error ? "onb-error" : undefined}
                className="min-h-16 w-full rounded-2xl border-2 border-[#302D24]/30 bg-white px-4 text-xl font-semibold outline-none focus:border-[#B75D29] focus:ring-4 focus:ring-[#B75D29]/20"
              />
              {step.input === "password" && (
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  aria-label={showPass ? "Ocultar contraseña" : "Mostrar contraseña"}
                  className="absolute right-2 top-1/2 grid h-12 w-12 -translate-y-1/2 place-items-center rounded-xl"
                >
                  {showPass ? <EyeOff size={22} aria-hidden /> : <Eye size={22} aria-hidden />}
                </button>
              )}
            </div>
          )}

          {error && (
            <p id="onb-error" role="alert" className="mt-3 rounded-2xl bg-[#FBEAEA] px-4 py-3 text-lg font-semibold text-[#7A1F1F]">
              {error}
            </p>
          )}

          <div className="mt-auto space-y-2 pt-6">
            {step.field !== "marketId" && (
              <button type="submit" disabled={busy} className="inline-flex min-h-16 w-full items-center justify-center gap-2 rounded-2xl bg-[#B75D29] text-xl font-extrabold text-white disabled:opacity-60">
                {busy ? "Abriendo tu puesto…" : i === STEPS.length - 1 ? "Abrir mi puesto" : "Siguiente"}
                {!busy && <ArrowRight size={22} aria-hidden />}
              </button>
            )}
            {step.optional && !(step.field === "location" && values.location) && (
              <button type="button" onClick={() => { if (step.field === "location") set(""); void next(""); }} className="min-h-14 w-full rounded-2xl text-lg font-semibold underline underline-offset-4">
                Saltar este paso
              </button>
            )}
          </div>
        </form>}
      </main>
    </div>
  );
}
