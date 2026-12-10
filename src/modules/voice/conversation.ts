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
export async function speakAssistant(text: string): Promise<void> {
  stopSpeakingAudio();
  // Quitar markdown para que suene natural
  const clean = text
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/~~/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 550);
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
