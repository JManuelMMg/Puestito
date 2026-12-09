"use client";

import { useEffect, useState } from "react";
import { Card, PageHeader, Btn, inputCls, Field } from "@/components/puestito/ui";
import { configureVoice } from "@/modules/voice/client";
import { speak } from "@/modules/voice/client";

export default function AjustesPage() {
  const [cfg, setCfg] = useState({
    enabled: true, rate: 1, volume: 1, announceAmount: true, announceProduct: true,
  });
  const [phone, setPhone] = useState("");
  const [saved, setSaved] = useState(false);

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

  function save() {
    localStorage.setItem("puestito-voice", JSON.stringify(cfg));
    configureVoice(cfg);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  function test() {
    speak("¡Te llegaron 85 pesos!", { ...cfg });
  }

  return (
    <div className="space-y-4 max-w-lg">
      <PageHeader title="Ajustes" subtitle="Voz, notificaciones y WhatsApp" />

      <Card className="p-5 space-y-4">
        <h2 className="font-bold">Anuncios de voz</h2>
        <label className="flex items-center justify-between text-sm">
          <span>Activar anuncios</span>
          <input type="checkbox" checked={cfg.enabled} onChange={(e) => setCfg({ ...cfg, enabled: e.target.checked })} className="h-5 w-5 accent-[#159B67]" />
        </label>
        <Field label={`Velocidad: ${cfg.rate.toFixed(1)}`}>
          <input type="range" min="0.5" max="2" step="0.1" value={cfg.rate} onChange={(e) => setCfg({ ...cfg, rate: Number(e.target.value) })} className="w-full accent-[#159B67]" />
        </Field>
        <Field label={`Volumen: ${Math.round(cfg.volume * 100)}%`}>
          <input type="range" min="0" max="1" step="0.1" value={cfg.volume} onChange={(e) => setCfg({ ...cfg, volume: Number(e.target.value) })} className="w-full accent-[#159B67]" />
        </Field>
        <label className="flex items-center justify-between text-sm">
          <span>Anunciar importe</span>
          <input type="checkbox" checked={cfg.announceAmount} onChange={(e) => setCfg({ ...cfg, announceAmount: e.target.checked })} className="h-5 w-5 accent-[#159B67]" />
        </label>
        <label className="flex items-center justify-between text-sm">
          <span>Anunciar producto</span>
          <input type="checkbox" checked={cfg.announceProduct} onChange={(e) => setCfg({ ...cfg, announceProduct: e.target.checked })} className="h-5 w-5 accent-[#159B67]" />
        </label>
        <div className="flex gap-2">
          <Btn variant="ghost" onClick={test}>Probar voz</Btn>
          <Btn onClick={save}>{saved ? "Guardado ✓" : "Guardar"}</Btn>
        </div>
        <p className="text-xs text-stone-400">
          Los anuncios usan la Web Speech API del navegador. Para funcionamiento en segundo plano
          se requiere la app Android (ver docs/PEY_INTEGRATION.md).
        </p>
      </Card>

      <Card className="p-5 space-y-3">
        <h2 className="font-bold">Reporte por WhatsApp</h2>
        <Field label="Tu número de WhatsApp">
          <input className={inputCls} placeholder="+52 55 1234 5678" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </Field>
        <p className="text-xs text-stone-400">
          El reporte diario de corte de caja se enviará cuando la integración de WhatsApp
          Business esté habilitada (requiere WHATSAPP_* en el servidor).
        </p>
        <Btn variant="ghost" disabled>Guardar (próximamente)</Btn>
      </Card>

      <Card className="p-5 space-y-3">
        <h2 className="font-bold">Cuenta bancaria CoDi</h2>
        <p className="text-sm text-stone-500">
          Para recibir pagos CoDi directamente en tu cuenta, un administrador debe registrar
          tu cuenta bancaria (CLABE) con PEY. Nunca compartas tu CLABE por chat.
        </p>
      </Card>
    </div>
  );
}
