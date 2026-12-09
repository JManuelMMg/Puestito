"use client";

import { useState } from "react";
import Link from "next/link";
import { Btn, Card, Field, inputCls } from "@/components/puestito/ui";

export default function PuestitoRegisterPage() {
  const [form, setForm] = useState({ name: "", email: "", password: "", phone: "" });
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    const res = await fetch("/api/v1/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const json = await res.json();
    setLoading(false);
    if (!res.ok || !json.ok) {
      setError(json.error ?? "No se pudo crear la cuenta");
      return;
    }
    setDone(true);
  }

  if (done) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F9F7] px-4">
        <Card className="w-full max-w-sm p-8 text-center">
          <h1 className="text-xl font-bold mb-2">¡Cuenta creada!</h1>
          <p className="text-sm text-stone-500 mb-6">
            Tu cuenta está lista. Un administrador de mercado deberá asignarte a un puesto.
          </p>
          <Link href="/puesto/login" className="text-[#168653] font-semibold">Ir a iniciar sesión →</Link>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F7F9F7] px-4">
      <Card className="w-full max-w-sm p-8">
        <h1 className="text-2xl font-bold text-[#17221C] mb-1">Crear cuenta</h1>
        <p className="text-sm text-stone-500 mb-6">Únete a Puestito como comerciante o administrador.</p>
        <form onSubmit={onSubmit} className="space-y-4">
          <Field label="Nombre completo">
            <input className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required minLength={2} />
          </Field>
          <Field label="Correo electrónico">
            <input className={inputCls} type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
          </Field>
          <Field label="Teléfono (opcional)">
            <input className={inputCls} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </Field>
          <Field label="Contraseña (mín. 8 caracteres)">
            <input className={inputCls} type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required minLength={8} />
          </Field>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <Btn type="submit" className="w-full" disabled={loading}>
            {loading ? "Creando…" : "Registrarme"}
          </Btn>
        </form>
        <p className="text-xs text-stone-400 mt-4 text-center">
          ¿Ya tienes cuenta? <Link href="/puesto/login" className="text-[#168653] font-medium">Inicia sesión</Link>
        </p>
      </Card>
    </div>
  );
}
