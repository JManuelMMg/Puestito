"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { QRCode } from "react-qr-code";
import { CheckCircle2, Clock3, Download, RefreshCw, Smartphone } from "lucide-react";
import { getGuestToken } from "@/lib/storefront/cart-client";
import { fmtMXN } from "@/lib/format";

export type CodiInfo = {
  qrId: string;
  qrString: string | null;
  amount: number;
  expiresAt: string | null;
  expired: boolean;
};

type Phase = "idle" | "waiting" | "expired" | "paid" | "creating";

const POLL_MS = 4000;

const headers = () => ({ "content-type": "application/json", "x-guest-token": getGuestToken() });

function mmss(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/**
 * Tarjeta para pagar un pedido con CoDi: QR escaneable, cuenta regresiva,
 * confirmación automática (webhook PEY + respaldo del servidor) y QR nuevo si vence.
 */
export default function CodiPayCard({
  orderId,
  orderNumber,
  initial,
  paid: initiallyPaid = false,
  onPaid,
}: {
  orderId: string;
  orderNumber: string;
  initial: CodiInfo | null;
  paid?: boolean;
  onPaid?: () => void;
}) {
  const [codi, setCodi] = useState<CodiInfo | null>(initial);
  const [phase, setPhase] = useState<Phase>(
    initiallyPaid ? "paid" : !initial ? "idle" : initial.expired ? "expired" : "waiting",
  );
  const [now, setNow] = useState(() => Date.now());
  const [error, setError] = useState("");
  const qrBoxId = useId();
  const onPaidRef = useRef(onPaid);
  useEffect(() => {
    onPaidRef.current = onPaid;
  }, [onPaid]);

  // Consulta el pedido mientras se espera el pago.
  useEffect(() => {
    if (phase !== "waiting") return;
    let alive = true;
    const tick = async () => {
      try {
        const res = await fetch(`/api/v1/store/orders/${orderId}`, { headers: headers(), credentials: "include", cache: "no-store" });
        const j = await res.json();
        if (!alive || !j?.ok) return;
        if (j.data.order.paymentStatus === "PAID") {
          setPhase("paid");
          if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) navigator.vibrate?.(150);
          onPaidRef.current?.();
        } else if (j.data.codi) {
          setCodi(j.data.codi);
          if (j.data.codi.expired) setPhase("expired");
        }
      } catch {
        /* sin señal: se vuelve a intentar en el siguiente ciclo */
      }
    };
    const t = setInterval(() => void tick(), POLL_MS);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [phase, orderId]);

  // Reloj de la cuenta regresiva.
  useEffect(() => {
    if (phase !== "waiting" || !codi?.expiresAt) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [phase, codi?.expiresAt]);

  const remaining = codi?.expiresAt ? new Date(codi.expiresAt).getTime() - now : null;
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- el QR venció en el reloj local
    if (phase === "waiting" && remaining !== null && remaining <= 0) setPhase("expired");
  }, [phase, remaining]);

  const newQr = useCallback(async () => {
    setPhase("creating");
    setError("");
    try {
      const res = await fetch(`/api/v1/store/orders/${orderId}/pay`, { method: "POST", headers: headers(), credentials: "include" });
      const j = await res.json().catch(() => null);
      if (!res.ok || !j?.ok) {
        if (res.status === 409) {
          setPhase("paid");
          return;
        }
        throw new Error(j?.error ?? "No se pudo generar el QR");
      }
      setCodi(j.data.codi);
      setNow(Date.now());
      setPhase("waiting");
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo generar el QR");
      setPhase(codi ? "expired" : "idle");
    }
  }, [orderId, codi]);

  /** Guarda el QR como imagen para subirlo en la app del banco (si se compra desde el mismo celular). */
  function downloadQr() {
    const svg = document.getElementById(qrBoxId)?.querySelector("svg");
    if (!svg) return;
    const data = new XMLSerializer().serializeToString(svg);
    const img = new Image();
    img.onload = () => {
      const size = 720;
      const pad = 48;
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, size, size);
      ctx.drawImage(img, pad, pad, size - pad * 2, size - pad * 2);
      const a = document.createElement("a");
      a.href = canvas.toDataURL("image/png");
      a.download = `codi-${orderNumber}.png`;
      a.click();
    };
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(data)}`;
  }

  if (phase === "paid") {
    return (
      <div className="mt-4 flex flex-col items-center gap-2 rounded-2xl bg-[#E8F3EC] p-6 text-center motion-safe:animate-[popIn_.4s_cubic-bezier(0.16,1,0.3,1)]" role="status" aria-live="polite">
        <span className="grid h-16 w-16 place-items-center rounded-full bg-[#1E7A4C] text-white motion-safe:animate-[pago-crece_.45s_cubic-bezier(0.34,1.56,0.64,1)]">
          <CheckCircle2 size={36} aria-hidden />
        </span>
        <p className="text-xl font-extrabold text-[#14532D]">¡Pago recibido!</p>
        <p className="text-base text-[#14532D]">El puesto ya tiene tu pedido {orderNumber}.</p>
      </div>
    );
  }

  if (phase === "idle") {
    return (
      <div className="mt-4 rounded-2xl border-2 border-dashed border-[#E4D3B3] p-5 text-center">
        <p className="text-base text-[#3D392F]">Aún no hay un QR para pagar este pedido.</p>
        {error && <p className="mt-2 text-sm text-[#96281B]" role="alert">{error}</p>}
        <button onClick={() => void newQr()} className="mt-3 inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#9A4A20] px-5 text-base font-bold text-white transition-colors hover:bg-[#7A3A18]">
          <Smartphone size={18} aria-hidden /> Pagar con CoDi
        </button>
      </div>
    );
  }

  const urgent = remaining !== null && remaining < 120_000;

  return (
    <div className="mt-4 rounded-2xl bg-[#FBF6EC] p-5 motion-safe:animate-[fadeUp_.35s_ease-out]">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-[#6E675A]">Paga con CoDi</p>
          <p className="text-2xl font-extrabold text-[#302D24] tnum">{fmtMXN(codi?.amount ?? 0)}</p>
        </div>
        {phase === "waiting" && remaining !== null && (
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold tnum ${urgent ? "bg-[#FBEAEA] text-[#96281B]" : "bg-white text-[#3D392F]"}`}
            aria-label={`El QR vence en ${mmss(remaining)}`}
          >
            <Clock3 size={14} aria-hidden /> {mmss(remaining)}
          </span>
        )}
      </div>

      <div className="relative mx-auto mt-4 w-fit">
        <div
          id={qrBoxId}
          className={`rounded-2xl border border-[#E4D8C3] bg-white p-3 shadow-sm transition-[filter,opacity] duration-300 motion-safe:animate-[popIn_.35s_cubic-bezier(0.16,1,0.3,1)] ${phase !== "waiting" ? "opacity-30 blur-[2px]" : ""}`}
        >
          {codi?.qrString ? (
            <QRCode value={codi.qrString} size={208} aria-label={`Código QR CoDi para pagar ${fmtMXN(codi.amount)}`} />
          ) : (
            <div className="grid h-[208px] w-[208px] place-items-center text-sm text-[#6E675A]">QR no disponible</div>
          )}
        </div>
        {phase !== "waiting" && (
          <div className="absolute inset-0 grid place-items-center">
            {phase === "creating" ? (
              <span className="h-9 w-9 animate-spin rounded-full border-[3px] border-[#9A4A20] border-t-transparent" aria-label="Generando QR" />
            ) : (
              <span className="rounded-full bg-[#302D24] px-4 py-2 text-sm font-bold text-white">QR vencido</span>
            )}
          </div>
        )}
      </div>

      {phase === "waiting" ? (
        <>
          <p className="mt-4 flex items-center justify-center gap-2 text-base font-semibold text-[#3D392F]" role="status" aria-live="polite">
            <span className="relative flex h-2.5 w-2.5" aria-hidden>
              <span className="absolute inline-flex h-full w-full rounded-full bg-[#D99D48] opacity-75 motion-safe:animate-ping" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#D99D48]" />
            </span>
            Esperando tu pago…
          </p>
          <ol className="mt-3 space-y-1.5 text-sm text-[#5C564A]">
            <li><b>1.</b> Abre la app de tu banco y entra a CoDi o “Pagar con QR”.</li>
            <li><b>2.</b> Escanea el código. Si compras desde este celular, guárdalo y súbelo desde tu galería.</li>
            <li><b>3.</b> Confirma el pago: esta pantalla se actualiza sola.</li>
          </ol>
          {codi?.qrString && (
            <button onClick={downloadQr} className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border-2 border-[#302D24] text-base font-bold text-[#302D24] transition-colors hover:bg-[#302D24] hover:text-white">
              <Download size={18} aria-hidden /> Guardar QR en mi galería
            </button>
          )}
        </>
      ) : phase === "expired" ? (
        <div className="mt-4 text-center">
          <p className="text-base text-[#3D392F]">Este QR ya no acepta pagos. Genera uno nuevo, tu pedido sigue apartado.</p>
          {error && <p className="mt-2 text-sm text-[#96281B]" role="alert">{error}</p>}
          <button onClick={() => void newQr()} className="mt-3 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#9A4A20] text-base font-bold text-white transition-colors hover:bg-[#7A3A18]">
            <RefreshCw size={18} aria-hidden /> Generar QR nuevo
          </button>
        </div>
      ) : null}
    </div>
  );
}
