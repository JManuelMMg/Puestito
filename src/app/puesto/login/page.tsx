"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Btn, Card, Field, inputCls } from "@/components/puestito/ui";
import { ArrowRight, ShieldCheck, Store, QrCode, BarChart3 } from "lucide-react";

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
      setError("Correo o contraseña incorrectos. Inténtalo de nuevo.");
      setLoading(false);
      return;
    }
    const session = await fetch("/api/auth/session").then((r) => r.json());
    const roles: string[] = session?.puestito?.roles ?? [];
    router.push(roles.some((r) => ADMIN_ROLES.includes(r)) ? "/admin" : "/puesto");
    router.refresh();
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-[#F7F9F7]">
      {/* Panel de marca (desktop) */}
      <div className="relative hidden lg:flex flex-col justify-between overflow-hidden bg-[#105C3B] p-12 text-white">
        <div
          className="absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              "radial-gradient(circle at 1px 1px, #fff 1px, transparent 0)",
            backgroundSize: "28px 28px",
          }}
          aria-hidden="true"
        />
        <div className="absolute -bottom-32 -left-32 h-96 w-96 rounded-full bg-[#168653]/50 blur-3xl" aria-hidden="true" />
        <div className="absolute top-24 right-16 h-56 w-56 rounded-full bg-[#F2B544]/20 blur-3xl" aria-hidden="true" />

        <Link href="/mercados" className="relative flex items-center gap-2.5 w-fit">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-white/15 text-white font-extrabold text-xl backdrop-blur">
            P
          </span>
          <span className="font-extrabold text-2xl tracking-tight">Puestito</span>
        </Link>

        <div className="relative max-w-md">
          <h2 className="text-4xl font-extrabold tracking-tight leading-[1.1]">
            El poder de tu negocio, en la palma de tu mano.
          </h2>
          <p className="mt-4 text-white/70 leading-relaxed">
            Cobra con CoDi, controla tu inventario y conoce tus ventas — sin
            comisiones por transacción.
          </p>
          <ul className="mt-8 space-y-3 text-sm">
            {[
              { icon: <QrCode size={18} />, text: "QR CoDi directo a tu cuenta bancaria" },
              { icon: <Store size={18} />, text: "Hecho para tianguis y mercados populares" },
              { icon: <BarChart3 size={18} />, text: "Cortes de caja y reportes automáticos" },
            ].map((f) => (
              <li key={f.text} className="flex items-center gap-3 text-white/85">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-white/10">{f.icon}</span>
                {f.text}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative flex items-center gap-2 text-xs text-white/50">
          <ShieldCheck size={14} /> Pagos procesados por PEY · Datos cifrados
        </p>
      </div>

      {/* Formulario */}
      <div className="flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-sm">
          <div className="lg:hidden flex items-center gap-2.5 mb-8">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-[#168653] text-white font-extrabold text-xl shadow-[0_4px_14px_rgba(22,134,83,0.35)]">
              P
            </span>
            <div>
              <p className="font-extrabold text-xl tracking-tight text-[#17221C]">Puestito</p>
              <p className="text-xs text-[#68756D]">El poder de tu negocio, en tu mano</p>
            </div>
          </div>

          <Card className="p-7 sm:p-8">
            <h1 className="text-xl font-bold text-[#17221C] tracking-tight">Iniciar sesión</h1>
            <p className="text-sm text-[#68756D] mt-1 mb-6">
              Entra a tu panel de vendedor o administración.
            </p>

            <form onSubmit={onSubmit} className="space-y-4">
              <Field label="Correo electrónico">
                <input
                  className={inputCls}
                  type="email"
                  name="email"
                  autoComplete="email"
                  inputMode="email"
                  spellCheck={false}
                  placeholder="tu@correo.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </Field>
              <Field label="Contraseña">
                <input
                  className={inputCls}
                  type="password"
                  name="password"
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </Field>
              {error && (
                <p className="text-sm text-[#D94B4B] bg-[#FBEAEA] rounded-xl px-3 py-2" role="alert">
                  {error}
                </p>
              )}
              <Btn type="submit" className="w-full !py-3.5" disabled={loading}>
                {loading ? "Entrando…" : "Iniciar sesión"}
                {!loading && <ArrowRight size={16} />}
              </Btn>
            </form>
          </Card>

          <p className="text-sm text-[#68756D] mt-6 text-center">
            ¿No tienes cuenta?{" "}
            <Link href="/puesto/registro" className="text-[#168653] font-semibold hover:underline">
              Registra tu puesto
            </Link>
          </p>
          <p className="text-xs text-[#68756D]/70 mt-3 text-center">
            <Link href="/mercados" className="hover:text-[#168653] hover:underline">← Explorar mercados</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
