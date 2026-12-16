"use client";

import { useEffect, useState } from "react";
import { Card, PageHeader, Btn, inputCls, Field } from "@/components/puestito/ui";
import { configureVoice, phrases, speak } from "@/modules/voice/client";
import { TicketPercent } from "lucide-react";
import { apiFetch } from "@/lib/fetch";
import TelegramCard from "@/components/puestito/TelegramCard";
import TwoFactorCard from "@/components/puestito/TwoFactorCard";
import StallLocationCard from "@/components/puestito/seller/StallLocationCard";
import PaymentAlertSettings from "@/components/puestito/seller/PaymentAlertSettings";
import PinSettings from "@/components/puestito/seller/PinSettings";
import { HelperModeCard } from "@/components/puestito/seller/HelperModeCard";
import { CodiStatusCard } from "@/components/puestito/seller/CodiStatusCard";
import { TextSizeSetting } from "@/components/puestito/text-size-setting";

export default function AjustesPage() {
  const [cfg, setCfg] = useState({
    enabled: true, rate: 1, volume: 1, announceAmount: true, announceProduct: true,
  });
  const [saved, setSaved] = useState(false);
  const [stallId, setStallId] = useState("");
  const [stallNumber, setStallNumber] = useState("");
  const [promotion, setPromotion] = useState("");
  const [promoSaved, setPromoSaved] = useState(false);
  const [promoBusy, setPromoBusy] = useState(false);

  useEffect(() => {
    const local = localStorage.getItem("puestito-voice");
    if (local) {
      try {
        const parsed = JSON.parse(local);
        // eslint-disable-next-line react-hooks/set-state-in-effect -- hidratación desde localStorage
        setCfg((c) => ({ ...c, ...parsed }));
        configureVoice(parsed);
      } catch { /* ignore */ }
    }
  }, []);

  async function loadStall() {
    const r = await apiFetch("/api/v1/dashboard");
    const j = await r.json();
    if (j.ok && j.data.stalls?.length) {
      const s = j.data.stalls[0];
      setStallId(s.id);
      setStallNumber(s.number);
      setPromotion(s.promotion ?? "");
    }
  }

  // eslint-disable-next-line react-hooks/set-state-in-effect -- carga inicial desde la API
  useEffect(() => { loadStall(); }, []);

  async function savePromotion() {
    if (!stallId) return;
    setPromoBusy(true);
    await apiFetch(`/api/v1/stalls/${stallId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ promotion: promotion.trim() || null }),
    });
    setPromoBusy(false);
    setPromoSaved(true);
    setTimeout(() => setPromoSaved(false), 2000);
  }

  function save() {
    localStorage.setItem("puestito-voice", JSON.stringify(cfg));
    configureVoice(cfg);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  function test() {
    speak(phrases.paymentReceived(85), { ...cfg });
  }

  return (
    <div className="space-y-4 max-w-lg">
      <PageHeader title="Ajustes" subtitle="Tu puesto, voz y notificaciones" />

      <PaymentAlertSettings />
      <PinSettings />
      <TwoFactorCard />
      <TextSizeSetting />
      <HelperModeCard />

      <Card className="p-5 space-y-4">
        <h2 className="font-bold">Anuncios de voz</h2>
        <label className="flex items-center justify-between text-base">
          <span>Activar anuncios</span>
          <input type="checkbox" checked={cfg.enabled} onChange={(e) => setCfg({ ...cfg, enabled: e.target.checked })} className="h-5 w-5 accent-[#B75D29]" />
        </label>
        <Field label={`Velocidad: ${cfg.rate.toFixed(1)}`}>
          <input type="range" min="0.5" max="2" step="0.1" value={cfg.rate} onChange={(e) => setCfg({ ...cfg, rate: Number(e.target.value) })} className="w-full accent-[#B75D29]" />
        </Field>
        <Field label={`Volumen: ${Math.round(cfg.volume * 100)}%`}>
          <input type="range" min="0" max="1" step="0.1" value={cfg.volume} onChange={(e) => setCfg({ ...cfg, volume: Number(e.target.value) })} className="w-full accent-[#B75D29]" />
        </Field>
        <label className="flex items-center justify-between text-base">
          <span>Anunciar importe</span>
          <input type="checkbox" checked={cfg.announceAmount} onChange={(e) => setCfg({ ...cfg, announceAmount: e.target.checked })} className="h-5 w-5 accent-[#B75D29]" />
        </label>
        <label className="flex items-center justify-between text-base">
          <span>Anunciar producto</span>
          <input type="checkbox" checked={cfg.announceProduct} onChange={(e) => setCfg({ ...cfg, announceProduct: e.target.checked })} className="h-5 w-5 accent-[#B75D29]" />
        </label>
        <div className="flex gap-2">
          <Btn variant="ghost" onClick={test}>Probar voz</Btn>
          <Btn onClick={save}>{saved ? "Guardado ✓" : "Guardar"}</Btn>
        </div>
        <p className="text-base text-[#3D392F]">
          Los anuncios usan la Web Speech API del navegador. Para funcionamiento en segundo plano
          se requiere la app Android (ver docs/PEY_INTEGRATION.md).
        </p>
      </Card>

      {stallId && (
        <Card className="p-5 space-y-3">
          <h2 className="font-bold flex items-center gap-2"><TicketPercent size={18} className="text-[#B75D29]" /> Tu puesto {stallNumber} en el mercado</h2>
          <Field label="Promoción visible para clientes">
            <input
              className={inputCls}
              value={promotion}
              onChange={(e) => setPromotion(e.target.value)}
              maxLength={140}
              placeholder="Ej. 2x1 en aguacate hoy · Descuento en tortillas"
            />
          </Field>
          <p className="text-base text-[#3D392F]">
            Se muestra en la ficha de tu puesto, en el mapa, el croquis y los resultados de búsqueda.
          </p>
          <Btn variant="ghost" disabled={promoBusy} onClick={savePromotion}>
            {promoSaved ? "Guardado ✓" : promoBusy ? "Guardando…" : "Guardar promoción"}
          </Btn>
        </Card>
      )}

      {stallId && <StallLocationCard stallId={stallId} />}

      <TelegramCard />

      <Card className="p-5 space-y-3">
        <h2 className="font-bold">Cuenta bancaria CoDi</h2>
        {stallId ? <CodiStatusCard stallId={stallId} showWhenReady /> : null}
        <p className="text-base text-[#3D392F]">
          Tus clientes te pagan con CoDi directo a esta cuenta. Nunca compartas tu CLABE por chat.
        </p>
      </Card>
    </div>
  );
}
