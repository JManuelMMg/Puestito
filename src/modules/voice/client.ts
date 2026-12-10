"use client";

/**
 * Anuncios de voz para el vendedor (Web Speech API).
 * La configuración fina vive en notification_preferences; aquí se leen
 * defaults razonables y se permite override por llamada.
 */

export interface VoiceConfig {
  enabled: boolean;
  lang: string;
  rate: number;
  pitch: number;
  volume: number;
  announceAmount: boolean;
  announceProduct: boolean;
}

const DEFAULTS: VoiceConfig = {
  enabled: true,
  lang: "es-MX",
  rate: 1,
  pitch: 1,
  volume: 1,
  announceAmount: true,
  announceProduct: true,
};

let currentConfig: VoiceConfig = DEFAULTS;

export function configureVoice(config: Partial<VoiceConfig>) {
  currentConfig = { ...currentConfig, ...config };
}

export function getVoiceConfig() {
  return currentConfig;
}

export function speak(text: string, override?: Partial<VoiceConfig>) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  const cfg = { ...currentConfig, ...override };
  if (!cfg.enabled) return;

  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = cfg.lang;
  utter.rate = cfg.rate;
  utter.pitch = cfg.pitch;
  utter.volume = cfg.volume;

  const voices = window.speechSynthesis.getVoices();
  const preferred =
    voices.find((v) => v.lang === "es-MX") ??
    voices.find((v) => v.lang.startsWith("es"));
  if (preferred) utter.voice = preferred;

  window.speechSynthesis.speak(utter);
}

export const phrases = {
  paymentReceived: (amount: number | string) =>
    `¡Te llegaron ${typeof amount === "number" ? "$" + amount.toFixed(2) : amount} pesos!`,
  saleCompleted: (amount: number | string) =>
    `¡Venta completada por ${typeof amount === "number" ? "$" + amount.toFixed(2) : amount} pesos!`,
  dailyTotal: (amount: number | string) =>
    `¡Llevas ${typeof amount === "number" ? "$" + amount.toFixed(2) : amount} pesos vendidos hoy!`,
};
