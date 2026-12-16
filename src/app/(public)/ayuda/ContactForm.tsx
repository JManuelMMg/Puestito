"use client";

import { useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { apiFetch, readJson, networkFail } from "@/lib/fetch";

const field =
  "mt-1 w-full rounded-xl border-2 border-[#E4D8C3] bg-white px-4 py-3 text-base text-[#302D24] outline-none focus:border-[#B75D29]";

export default function ContactForm() {
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setError(null);
    setState("sending");
    const j = await apiFetch("/api/v1/store/contact", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: form.get("name"),
        email: form.get("email"),
        contact: form.get("contact"),
        message: form.get("message"),
      }),
    }).then(readJson, networkFail);
    if (j.ok) {
      setState("sent");
    } else {
      setError(j.error === "Email inválido" ? "Revisa tu correo: parece que le falta algo." : j.error ?? "No se pudo enviar. Intenta de nuevo.");
      setState("idle");
    }
  }

  if (state === "sent") {
    return (
      <div role="status" className="mt-4 flex items-start gap-3 rounded-2xl border-2 border-[#2F7A4D]/30 bg-[#EEF7F0] p-5">
        <CheckCircle2 className="mt-0.5 shrink-0 text-[#2F7A4D]" size={22} aria-hidden />
        <div>
          <p className="text-base font-bold text-[#302D24]">Recibimos tu mensaje</p>
          <p className="text-base text-[#3D392F]">Te escribiremos al correo que nos dejaste.</p>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="mt-4 grid gap-4 rounded-2xl border border-[#E4D8C3] bg-white p-5 sm:grid-cols-2">
      <label className="block text-sm font-semibold text-[#302D24]">
        Tu nombre
        <input name="name" required maxLength={120} autoComplete="name" className={field} />
      </label>
      <label className="block text-sm font-semibold text-[#302D24]">
        Tu correo
        <input name="email" type="email" required autoComplete="email" inputMode="email" className={field} />
      </label>
      <label className="block text-sm font-semibold text-[#302D24] sm:col-span-2">
        Teléfono o Telegram <span className="font-normal text-[#6B6457]">(opcional)</span>
        <input name="contact" maxLength={40} autoComplete="tel" inputMode="tel" className={field} />
      </label>
      <label className="block text-sm font-semibold text-[#302D24] sm:col-span-2">
        ¿Qué pasó?
        <textarea
          name="message"
          required
          maxLength={4000}
          rows={5}
          placeholder="Cuéntanos qué necesitas. Si es sobre un pedido o un pago, incluye la fecha y el monto."
          className={field}
        />
      </label>
      {error && (
        <p role="alert" className="text-base font-semibold text-[#B42318] sm:col-span-2">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={state === "sending"}
        className="min-h-14 rounded-2xl bg-[#B75D29] text-lg font-bold text-white hover:bg-[#8A4219] disabled:opacity-60 sm:col-span-2"
      >
        {state === "sending" ? "Enviando…" : "Enviar mensaje"}
      </button>
    </form>
  );
}
