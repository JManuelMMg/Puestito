"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Btn, Card, Field, inputCls } from "@/components/puestito/ui";

const ADMIN_ROLES = ["SUPER_ADMIN", "ORGANIZATION_ADMIN", "MARKET_ADMIN", "MARKET_SUPERVISOR", "ANALYST"];

export default function PuestitoLoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    const res = await signIn("puestito", { email, password, redirect: false });
    if (res?.error) {
      setError("Correo o contraseña incorrectos.");
      setLoading(false);
      return;
    }
    // Decidir destino según roles en el JWT (segunda llamada a session)
    const session = await fetch("/api/auth/session").then((r) => r.json());
    const roles: string[] = session?.puestito?.roles ?? [];
    router.push(roles.some((r) => ADMIN_ROLES.includes(r)) ? "/admin" : "/puesto");
    router.refresh();
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#FFF9ED] px-4">
      <Card className="w-full max-w-sm p-8">
        <div className="flex items-center gap-2 mb-1">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#159B67] text-white font-bold text-lg">P</span>
          <h1 className="text-2xl font-bold text-[#202923]">Puestito</h1>
        </div>
        <p className="text-sm text-stone-500 mb-6">El poder de tu negocio, en la palma de tu mano.</p>

        <form onSubmit={onSubmit} className="space-y-4">
          <Field label="Correo electrónico">
            <input className={inputCls} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
          </Field>
          <Field label="Contraseña">
            <input className={inputCls} type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
          </Field>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <Btn type="submit" className="w-full" disabled={loading}>
            {loading ? "Entrando…" : "Iniciar sesión"}
          </Btn>
        </form>

        <p className="text-xs text-stone-400 mt-6 text-center">
          ¿No tienes cuenta?{" "}
          <Link href="/puesto/registro" className="text-[#159B67] font-medium">Regístrate</Link>
        </p>
        <p className="text-xs text-stone-400 mt-2 text-center">
          <Link href="/" className="hover:underline">← Volver a la tienda</Link>
        </p>
      </Card>
    </div>
  );
}
