"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import { StallPanel, AuthField, authInputCls } from "@/components/puestito/auth/StallPanel";
import SecondFactorStep from "@/components/puestito/auth/SecondFactorStep";
import { decodeFactor, type FactorMessage } from "@/lib/factor-message";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [passwordFocus, setPasswordFocus] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shake, setShake] = useState(0);
  const [loading, setLoading] = useState(false);
  const [factor, setFactor] = useState<FactorMessage | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const res = await signIn("puestito", { email, password, redirect: false });
    setLoading(false);
    const pending = decodeFactor(res?.error);
    if (pending) {
      setFactor(pending);
      setLoading(false);
      return;
    }
    if (res?.error) {
      setError("Correo o contraseña incorrectos. Revísalos e inténtalo de nuevo.");
      setShake((n) => n + 1);
      return;
    }
    enter();
  }

  function enter() {
    router.push("/cuenta");
    router.refresh();
  }

  return (
    <div className="mx-auto grid max-w-6xl overflow-hidden lg:my-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:rounded-[32px] lg:shadow-[0_30px_60px_-40px_rgb(48_45_36/0.6)]">
      <StallPanel
        title="¡Qué gusto verte de nuevo!"
        lines={[
          "Revisa tus pedidos y cuándo están listos para recoger.",
          "Guarda tus puestos y productos favoritos.",
          "Canelito te ayuda a encontrar lo que buscas.",
        ]}
        hide={passwordFocus && !showPassword}
      />

      <div className="flex justify-center bg-[#F3E9D7] px-5 py-10 lg:items-center lg:py-14">
        <div className="w-full max-w-[400px]">
          <h1 className="entra font-display text-[clamp(2rem,4vw,2.75rem)] font-extrabold leading-none tracking-[-0.035em] text-[#302D24]">
            {factor ? "Confirma que eres tú" : "Inicia sesión"}
          </h1>
          <p className="entra mt-3 text-[#6E675A]" style={{ ["--d" as string]: "0.08s" }}>
            Accede a tus pedidos y direcciones.
          </p>

          {factor && (
            <div className="mt-8">
              <SecondFactorStep
                email={email}
                password={password}
                first={factor}
                onDone={enter}
                onBack={() => {
                  setFactor(null);
                  setLoading(false);
                }}
              />
            </div>
          )}

          {!factor && <form
            key={shake}
            onSubmit={submit}
            className={`mt-8 space-y-5 ${shake ? "sacude" : "entra"}`}
            style={{ ["--d" as string]: "0.16s" }}
          >
            <AuthField label="Correo electrónico">
              <input
                type="email"
                name="email"
                autoComplete="email"
                inputMode="email"
                spellCheck={false}
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tu@correo.com"
                aria-invalid={!!error}
                className={authInputCls}
              />
            </AuthField>
            <AuthField label="Contraseña">
              <span className="relative block">
                <input
                  type={showPassword ? "text" : "password"}
                  name="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onFocus={() => setPasswordFocus(true)}
                  onBlur={() => setPasswordFocus(false)}
                  placeholder="Tu contraseña"
                  aria-invalid={!!error}
                  className={`${authInputCls} pr-14`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                  aria-pressed={showPassword}
                  className="absolute right-2 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-xl text-[#6E675A] transition hover:bg-[#302D24]/5 hover:text-[#302D24] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#B75D29]/20"
                >
                  {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                </button>
              </span>
            </AuthField>

            {error && (
              <p className="rounded-2xl bg-[#FBEAEA] px-4 py-3 text-sm font-medium text-[#A33A2B]" role="alert">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="group inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#B75D29] px-5 py-4 text-base font-bold text-white shadow-[0_14px_26px_-14px_rgb(183_93_41/0.9)] transition hover:bg-[#9A4A20] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#B75D29]/35 active:scale-[0.99] disabled:cursor-wait disabled:opacity-70"
            >
              {loading ? "Entrando…" : "Entrar"}
              {!loading && <ArrowRight size={18} className="transition-transform group-hover:translate-x-0.5" aria-hidden />}
            </button>
          </form>}

          <div className="entra mt-8 border-t border-[#302D24]/10 pt-6" style={{ ["--d" as string]: "0.24s" }}>
            <p className="text-[15px] text-[#302D24]">
              ¿No tienes cuenta?{" "}
              <Link href="/registrarse" className="font-bold text-[#B75D29] underline-offset-4 hover:underline">
                Regístrate
              </Link>
            </p>
            <p className="mt-3 text-sm text-[#6E675A]">
              ¿Tienes un puesto?{" "}
              <Link href="/puesto/login" className="font-semibold text-[#302D24] underline decoration-[#B75D29]/40 underline-offset-4 hover:text-[#B75D29]">
                Entra como vendedor
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
