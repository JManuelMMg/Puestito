"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { CanelitoSticker } from "@/components/puestito/canelito-sticker";
import { readJson, networkFail } from "@/lib/fetch";

interface Account { clabeLast4: string | null; codiStatus: "PENDING" | "PROCESSING" | "ACTIVE" | "ERROR" | "DISABLED" }

/**
 * "¿Ya puedo cobrar con CoDi?": el vendedor ve en qué paso va su CLABE (Banxico tarda hasta
 * 5 días hábiles) y qué sí puede hacer mientras. No se muestra nada cuando ya está todo listo.
 */
export function CodiStatusCard({ stallId, showWhenReady = false }: { stallId: string; showWhenReady?: boolean }) {
  const [state, setState] = useState<{ accounts: Account[]; stallStatus: string | null } | null>(null);

  useEffect(() => {
    if (!stallId) return;
    let alive = true;
    fetch(`/api/v1/stalls/${stallId}/bank-account`)
      .then(readJson, networkFail)
      .then((j: { ok: boolean; data?: { accounts: Account[]; stallStatus: string | null } }) => {
        if (alive && j.ok && j.data) setState(j.data);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [stallId]);

  if (!state) return null;
  const account = state.accounts.find((a) => a.codiStatus === "ACTIVE") ?? state.accounts[0];
  const last4 = account?.clabeLast4 ? `terminación ${account.clabeLast4}` : "";

  if (!account) {
    return (
      <Shell sticker="mi-cartera" title="Para cobrar con CoDi falta tu CLABE">
        <p>Es la cuenta donde te llega el dinero de tus clientes. Mientras tanto ya puedes cobrar en efectivo y cargar tus productos.</p>
        <Action href="/puesto/primer-cobro?paso=clabe">Agregar mi CLABE</Action>
      </Shell>
    );
  }

  if (account.codiStatus === "ERROR" || account.codiStatus === "DISABLED") {
    return (
      <Shell sticker="error" motion="wiggle" title="Banxico no aceptó tu CLABE" tone="warn">
        <p>Revisa que los 18 números y el nombre del titular sean iguales a tu estado de cuenta, y regístrala otra vez. Tu dinero no se movió.</p>
        <Action href="/puesto/primer-cobro?paso=clabe">Registrar mi CLABE de nuevo</Action>
      </Shell>
    );
  }

  if (account.codiStatus === "PENDING" || account.codiStatus === "PROCESSING") {
    return (
      <Shell sticker="revisando" title="Banxico está validando tu CLABE">
        <ol className="space-y-2" aria-label="Avance para cobrar con CoDi">
          <Step done>Registraste tu CLABE {last4}</Step>
          <Step current>Banxico la valida: puede tardar hasta 5 días hábiles</Step>
          <Step>Te avisamos aquí en cuanto quede lista para cobrar con CoDi</Step>
        </ol>
        <p className="font-semibold">Mientras tanto ya puedes cobrar en efectivo, cargar tus productos y practicar un cobro.</p>
      </Shell>
    );
  }

  // CLABE activa. Si el puesto aún no está aprobado por el mercado, se dice claro.
  if (state.stallStatus && state.stallStatus !== "ACTIVE") {
    return (
      <Shell sticker="espera" title="Tu CLABE ya está lista">
        <p>Solo falta que el administrador de tu mercado apruebe tu puesto. En cuanto lo haga podrás cobrar con CoDi.</p>
      </Shell>
    );
  }

  if (!showWhenReady) return null;
  return (
    <Shell sticker="todo-listo" motion="none" title="Ya cobras con CoDi">
      <p>Los pagos te llegan directo a tu cuenta {last4}.</p>
    </Shell>
  );
}

function Shell({ sticker, motion = "float", title, tone, children }: { sticker: Parameters<typeof CanelitoSticker>[0]["name"]; motion?: "float" | "wiggle" | "none"; title: string; tone?: "warn"; children: React.ReactNode }) {
  return (
    <section
      aria-label={title}
      className={`flex items-start gap-3 rounded-3xl border-2 p-4 text-[#302D24] ${tone === "warn" ? "border-[#D99D48] bg-[#FFF1D6]" : "border-[#E4D3B3] bg-[#FFFBF3]"}`}
    >
      <CanelitoSticker name={sticker} size={80} motion={motion} className="shrink-0" />
      <div className="min-w-0 flex-1 space-y-2 text-base leading-relaxed text-[#3D392F]">
        <h2 className="text-lg font-extrabold leading-snug text-[#302D24]">{title}</h2>
        {children}
      </div>
    </section>
  );
}

function Step({ done, current, children }: { done?: boolean; current?: boolean; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2" aria-current={current ? "step" : undefined}>
      <span
        className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 text-sm font-bold ${done ? "border-[#1E7A4C] bg-[#1E7A4C] text-white" : current ? "border-[#B75D29] bg-white" : "border-[#302D24]/25 bg-white"}`}
        aria-hidden
      >
        {done ? <Check size={14} strokeWidth={3} /> : current ? <span className="pulso h-2 w-2 rounded-full bg-[#B75D29]" /> : null}
      </span>
      <span className={current ? "font-semibold text-[#302D24]" : ""}>
        {done && <span className="sr-only">Hecho: </span>}
        {current && <span className="sr-only">En proceso: </span>}
        {children}
      </span>
    </li>
  );
}

function Action({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="puestito-focus inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#B75D29] px-4 text-lg font-bold text-white">
      {children} <ArrowRight size={20} aria-hidden />
    </Link>
  );
}
