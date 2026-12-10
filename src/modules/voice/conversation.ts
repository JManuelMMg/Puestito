"use client";

/**
 * Conversación por voz del chatbot Puestito.
 * - STT: Web Speech API (SpeechRecognition, es-MX) — gratis y local en Chrome/Edge.
 * - TTS: POST /api/v1/tts (NVIDIA Magpie) con fallback a speechSynthesis.
 */

import { speak as browserSpeak } from "@/modules/voice/client";

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
}

export function isSpeechRecognitionSupported(): boolean {
  if (typeof window === "undefined") return false;
  const w = window as unknown as Record<string, unknown>;
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

export interface RecognizerCallbacks {
  onInterim?: (text: string) => void;
  onFinal: (text: string) => void;
  onEnd?: () => void;
  onError?: (error: string) => void;
}

export interface Recognizer {
  stop: () => void;
  abort: () => void;
}

export function createRecognizer(callbacks: RecognizerCallbacks): Recognizer | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as Record<string, unknown>;
  const Ctor = (w.SpeechRecognition ?? w.webkitSpeechRecognition) as SpeechRecognitionCtor | undefined;
  if (!Ctor) return null;

  const rec = new Ctor();
  rec.lang = "es-MX";
  rec.interimResults = true;
  rec.continuous = false;
  rec.maxAlternatives = 1;

  let finalTranscript = "";
  let ended = false;

  rec.onresult = (event) => {
    let interim = "";
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const result = event.results[i];
      const transcript = result[0]?.transcript ?? "";
      if (result.isFinal) finalTranscript += transcript;
      else interim += transcript;
    }
    if (interim) callbacks.onInterim?.(interim);
  };

  rec.onend = () => {
    if (ended) return;
    ended = true;
    const text = finalTranscript.trim();
    callbacks.onEnd?.();
    if (text) callbacks.onFinal(text);
  };

  rec.onerror = (event) => {
    if (ended) return;
    ended = true;
    callbacks.onEnd?.();
    callbacks.onError?.(event.error ?? "unknown");
  };

  try {
    rec.start();
  } catch {
    return null;
  }

  return {
    stop: () => {
      try { rec.stop(); } catch { /* ya detenido */ }
    },
    abort: () => {
      ended = true;
      try { rec.abort(); } catch { /* noop */ }
    },
  };
}

// ─── TTS (NVIDIA Magpie vía /api/v1/tts) ───────────────────────────

let currentAudio: HTMLAudioElement | null = null;

export function stopSpeakingAudio() {
  if (currentAudio) {
    currentAudio.pause();
    currentAudio = null;
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

/**
 * Reproduce la respuesta del asistente por voz.
 * Intenta NVIDIA Magpie (mejor calidad) y cae al TTS del navegador.
 */
/**
 * Convierte el markdown/datos del chat a texto pensado para leerse en voz alta:
 * precios → "38 pesos", porcentajes → "45 por ciento", sin viñetas ni símbolos.
 */
function toSpeakable(text: string): string {
  let t = text;

  // Quitar enlaces y URLs (conservar el texto del enlace)
  t = t.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
  t = t.replace(/https?:\/\/\S+/g, "");

  // Markdown: negritas, cursivas, tachado, código, encabezados, viñetas
  t = t.replace(/\*\*([^*]+)\*\*/g, "$1");
  t = t.replace(/\*([^*]+)\*/g, "$1");
  t = t.replace(/~~([^~]+)~~/g, "$1");
  t = t.replace(/`([^`]+)`/g, "$1");
  t = t.replace(/^#{1,6}\s*/gm, "");
  t = t.replace(/^\s*[-*•▪◦]\s+/gm, "");
  t = t.replace(/^\s*\d+[.)]\s+/gm, "");

  // Símbolos → palabras
  t = t.replace(/\$(\d+)\.(\d{2})\b/g, "$1 pesos $2 centavos");
  t = t.replace(/\$(\d+)\b/g, "$1 pesos");
  t = t.replace(/(\d+(?:\.\d+)?)\s*%/g, "$1 por ciento");
  t = t.replace(/(\d+)\s*[*x×]\s*(\d+)/g, "$1 por $2"); // 2x1, 3*2
  t = t.replace(/&/g, " y ");
  t = t.replace(/\+/g, " más ");
  t = t.replace(/★/g, " estrellas ");
  t = t.replace(/[☆✦✧]/g, "");

  // Emojis y símbolos decorativos
  t = t.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, "");

  // Separadores: saltos de línea → pausa, dos puntos/comas → coma natural
  t = t.replace(/\n+/g, ". ");
  t = t.replace(/[:;]/g, ",");
  t = t.replace(/[()\[\]{}<>|\\_^~=→⇒➜←↔]/g, " ");
  t = t.replace(/\s+/g, " ").trim();

  // Limpiar restos: "..", comas dobles, espacios antes de puntuación
  t = t.replace(/\.{2,}/g, ".");
  t = t.replace(/,\s*,+/g, ",");
  t = t.replace(/\s+([.,!?])/g, "$1");

  return t.slice(0, 600);
}

export async function speakAssistant(text: string): Promise<void> {
  stopSpeakingAudio();
  const clean = toSpeakable(text);
  if (!clean) return;

  try {
    const res = await fetch("/api/v1/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: clean }),
    });
    if (!res.ok) throw new Error(`tts ${res.status}`);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    currentAudio = audio;
    audio.onended = () => {
      URL.revokeObjectURL(url);
      if (currentAudio === audio) currentAudio = null;
    };
    audio.onerror = () => {
      URL.revokeObjectURL(url);
      if (currentAudio === audio) currentAudio = null;
      browserSpeak(clean, { lang: "es-MX" });
    };
    await audio.play();
    return;
  } catch {
    browserSpeak(clean, { lang: "es-MX" });
  }
}
