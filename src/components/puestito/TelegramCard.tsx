"use client";

import { useCallback, useEffect, useState } from "react";
import { Send } from "lucide-react";
import { Btn, Card } from "@/components/puestito/ui";
import { apiFetch, networkFail, readJson } from "@/lib/fetch";

/** Vincular o desvincular el Telegram de la persona que tiene la sesión (vendedor o administrador). */
export default function TelegramCard({ admin = false }: { admin?: boolean }) {
  const [status, setStatus] = useState<{ linked: boolean; configured: boolean } | null>(null);
  const [deepLink, setDeepLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const j = await apiFetch("/api/v1/telegram").then(readJson, networkFail);
    if (j.ok) setStatus({ linked: j.data.linked, configured: j.data.configured });
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga inicial desde la API
    void load();
    // Al volver de Telegram la tarjeta se actualiza sola.
    window.addEventListener("focus", load);
    return () => window.removeEventListener("focus", load);
  }, [load]);

  async function send(method: "POST" | "DELETE") {
    setBusy(true);
    setError("");
    const j = await apiFetch("/api/v1/telegram", { method }).then(readJson, networkFail);
    setBusy(false);
    if (!j.ok) return setError(j.error ?? "No se pudo completar. Intenta de nuevo.");
    setDeepLink(method === "POST" ? j.data.deepLink : null);
    if (method === "POST" && !j.data.deepLink) setError("Falta configurar el usuario del bot en el servidor.");
    if (method === "DELETE") void load();
  }

  return (
    <Card className="p-5 space-y-3">
      <h2 className="font-bold flex items-center gap-2">
        <Send size={18} className="text-[#B75D29]" aria-hidden /> Telegram
      </h2>
      {!status ? (
        <p className="text-base text-[#3D392F]">Cargando…</p>
      ) : !status.configured ? (
        <p className="text-base text-[#3D392F]">Los avisos por Telegram todavía no están activados en Puestito.</p>
      ) : status.linked ? (
        <>
          <p className="text-base text-emerald-700 font-medium">Telegram vinculado</p>
          <p className="text-base text-[#3D392F]">
            {admin ? "Cada noche con ventas te llega el corte de tus mercados." : "Te avisamos de cada pago CoDi y, si vendiste, cada noche te llega tu corte del día."} Escríbele «ventas», «caja», «inventario» o «reporte» cuando quieras.
          </p>
          <Btn variant="ghost" disabled={busy} onClick={() => void send("DELETE")}>Desvincular</Btn>
        </>
      ) : (
        <>
          <p className="text-base text-[#3D392F]">
            {admin
              ? "Consulta desde Telegram las ventas, pagos e inventario de tus mercados y recibe el corte cada noche."
              : "Recibe en Telegram un aviso de cada pago CoDi y tu corte del día cada noche. También puedes preguntarle por tus ventas, caja e inventario."}
          </p>
          {deepLink ? (
            <>
              <a
                href={deepLink}
                target="_blank"
                rel="noreferrer"
                className="puestito-focus inline-flex min-h-12 items-center gap-2 rounded-2xl bg-[#B75D29] px-5 text-base font-bold text-white hover:bg-[#9A4A20]"
              >
                <Send size={16} aria-hidden /> Abrir Telegram para vincular
              </a>
              <p className="text-base text-[#3D392F]">Se abre el chat con el bot: toca «Iniciar» y regresa aquí. El enlace dura 10 minutos.</p>
            </>
          ) : (
            <Btn onClick={() => void send("POST")} disabled={busy}>{busy ? "Generando…" : "Vincular mi Telegram"}</Btn>
          )}
        </>
      )}
      {error && <p role="alert" className="text-base font-semibold text-[#A12626]">{error}</p>}
    </Card>
  );
}
