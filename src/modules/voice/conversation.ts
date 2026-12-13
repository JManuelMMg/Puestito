"use client";

/**
 * Conversación por voz del chatbot Puestito.
 * - STT: Web Speech API (SpeechRecognition, es-MX) — gratis y local en Chrome/Edge.
 * - TTS: POST /api/v1/tts (NVIDIA Magpie) con fallback a speechSynthesis.
 */

import { speak as browserSpeak } from "@/modules/voice/client";
import { youthfulVoice } from "@/modules/voice/pitch-shift";

/** Tono de la voz de respaldo del navegador (0–2): más alto para que Canelito suene joven. */
const BROWSER_YOUTH_PITCH = 1.5;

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

// ─── Reconocimiento continuo para "Canelito En Vivo" ────────────────

export interface LiveRecognizerCallbacks {
  /** Texto parcial de la frase en curso. */
  onInterim?: (text: string) => void;
  /** Frase finalizada (cada segmento isFinal en modo continuo). */
  onFinal: (text: string) => void;
  onError?: (error: string) => void;
}

export interface LiveRecognizer {
  stop: () => void;
  abort: () => void;
  /** Pausa la escucha mientras el asistente reproduce audio. */
  pause: () => void;
  /** Reanuda la escucha al terminar el audio. */
  resume: () => void;
}

/**
 * SpeechRecognition en modo continuo para la conversación por voz.
 * Se reinicia solo al terminar cada sesión de reconocimiento mientras
 * el modo En Vivo esté activo. El llamador decide qué hacer con cada
 * frase final (enviar al chat, interrumpir al asistente, etc.).
 */
export function createLiveRecognizer(
  callbacks: LiveRecognizerCallbacks,
): LiveRecognizer | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as Record<string, unknown>;
  const Ctor = (w.SpeechRecognition ??
    w.webkitSpeechRecognition) as SpeechRecognitionCtor | undefined;
  if (!Ctor) return null;

  let rec: SpeechRecognitionLike | null = null;
  let aborted = false;
  let speaking = false;

  const start = () => {
    if (aborted) return;
    rec = new Ctor();
    rec.lang = "es-MX";
    rec.interimResults = true;
    rec.continuous = true;
    rec.maxAlternatives = 1;

    let buffer = "";

    rec.onresult = (event) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const transcript = result[0]?.transcript ?? "";
        if (result.isFinal) {
          buffer += (buffer ? " " : "") + transcript.trim();
        } else {
          interim += transcript;
        }
      }
      callbacks.onInterim?.((buffer + " " + interim).trim());
      // Emitir la frase acumulada cuando hay una pausa natural:
      // el navegador marca isFinal por segmento; publicamos el buffer
      // completo para que el caller lo trate como una intervención.
      if (buffer.trim().length > 0) {
        const text = buffer.trim();
        buffer = "";
        callbacks.onFinal(text);
      }
    };

    rec.onerror = (event) => {
      const err = event.error ?? "unknown";
      if (err === "aborted" || err === "no-speech") return;
      callbacks.onError?.(err);
    };

    rec.onend = () => {
      rec = null;
      // Auto-restart mientras la sesión siga activa y no estemos
      // reproduciendo la voz del asistente.
      if (!aborted && !speaking) setTimeout(start, 150);
    };

    try {
      rec.start();
    } catch {
      // Algunos navegadores exigen gesto de usuario; el caller reintenta.
    }
  };

  /** Pausa la escucha (mientras Canelito habla). */
  const pause = () => {
    speaking = true;
    try {
      rec?.abort();
    } catch {
      /* noop */
    }
  };
  /** Reanuda la escucha tras terminar el audio. */
  const resume = () => {
    speaking = false;
    setTimeout(start, 150);
  };

  start();

  return {
    stop: () => {
      aborted = true;
      speaking = false;
      try {
        rec?.stop();
      } catch {
        /* noop */
      }
      rec = null;
    },
    abort: () => {
      aborted = true;
      speaking = false;
      try {
        rec?.abort();
      } catch {
        /* noop */
      }
      rec = null;
    },
    pause,
    resume,
  };
}

/** Mensaje claro para los errores de reconocimiento de voz del navegador. */
export function recognitionErrorMessage(error: string): string | null {
  switch (error) {
    case "not-allowed":
    case "service-not-allowed":
      return "Permite el micrófono en tu navegador para hablar con Canelito.";
    case "audio-capture":
      return "No encontramos un micrófono en este dispositivo.";
    case "network":
      return "El reconocimiento de voz necesita conexión a internet.";
    case "no-speech":
    case "aborted":
      return null;
    default:
      return "No te escuché bien. Intenta de nuevo.";
  }
}

// ─── Preferencias de voz del asistente (solo en este dispositivo) ─────

export interface ChatVoicePrefs {
  /** Velocidad de lectura: 0.85 lenta, 1 normal, 1.2 rápida. */
  rate: number;
  /** Modo manos libres: tras responder, vuelve a escuchar solo. */
  handsFree: boolean;
}

const PREFS_KEY = "puestito.chat.voice";
const DEFAULT_PREFS: ChatVoicePrefs = { rate: 1, handsFree: false };

export function loadVoicePrefs(): ChatVoicePrefs {
  if (typeof window === "undefined") return DEFAULT_PREFS;
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<ChatVoicePrefs>) : {};
    const rate = typeof parsed.rate === "number" && parsed.rate >= 0.7 && parsed.rate <= 1.5 ? parsed.rate : 1;
    return { rate, handsFree: parsed.handsFree === true };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function saveVoicePrefs(prefs: ChatVoicePrefs) {
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    /* almacenamiento no disponible */
  }
}

// ─── TTS (NVIDIA Magpie vía /api/v1/tts) ───────────────────────────

let currentAudio: HTMLAudioElement | null = null;
let currentDone: (() => void) | null = null;

export function stopSpeakingAudio() {
  if (currentAudio) {
    currentAudio.pause();
    currentAudio = null;
  }
  // Una lectura interrumpida cuenta como terminada (libera a quien espera).
  const done = currentDone;
  currentDone = null;
  done?.();
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

/**
 * Reproduce la respuesta del asistente por voz.
 * Intenta NVIDIA Magpie (mejor calidad) y cae al TTS del navegador.
 * Devuelve una promesa que resuelve cuando el audio termina (o falla),
 * para que el modo En Vivo sepa cuándo reanudar el micrófono.
 */
/**
 * Convierte el markdown/datos del chat a texto pensado para leerse en voz alta:
 * "$1,234.50 MXN" → "mil 234 pesos 50 centavos", "09:00 – 18:00" →
 * "9 en punto a 6 en punto", sin viñetas, emojis ni signos de puntuación.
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

  // Precio por unidad: "45/kg", "$22 MXN/kg" → "por kg" (antes de tocar $)
  t = t.replace(
    /\/\s*(kg|kilos?|g|gramos?|lts?|litros?|pzas?|piezas?|doc|docena|paqs?|paquetes?|cajas?)\b/gi,
    " por $1",
  );

  // Moneda: "$1,234.50 MXN" → "1234 pesos 50 centavos" (sin comas ni $ ni MXN)
  t = t.replace(/\$\s*([\d,]+)\.(\d{2})\s*(?:MXN)?\b/gi, (_m, n: string, c: string) =>
    `${n.replace(/,/g, "")} pesos${c === "00" ? "" : ` ${c} centavos`}`,
  );
  t = t.replace(/\$\s*([\d,]+)\s*(?:MXN)?\b/gi, (_m, n: string) => `${n.replace(/,/g, "")} pesos`);
  t = t.replace(/\bMXN\b/g, "pesos");
  // Decimales de dos cifras sin $ ("38.50") → dinero (pero no cantidades: "1.25 kg")
  t = t.replace(
    /\b(\d{1,3}(?:,\d{3})+|\d+)\.(\d{2})\b(?!\s*(?:kg|kilos?|g|gramos?|lts?|litros?|pzas?|pz|piezas?|doc|docena|paqs?|paq|paquetes?|cajas?|h|hrs?|min|mb|gb)\b)\s*(?:MXN)?/gi,
    (_m, n: string, c: string) =>
      `${n.replace(/,/g, "")} pesos${c === "00" ? "" : ` ${c} centavos`}`,
  );

  // Rangos: "09:00 – 18:00" → "09:00 a 18:00"; "Lun-Dom" → "Lun a Dom"
  t = t.replace(/(\d)\s*[-–—]\s*(?=\d)/g, "$1 a ");
  t = t.replace(/(?<=[a-záéíóúñ])[-–—](?=[a-záéíóúñ])/gi, " a ");
  // Guiones restantes → pausa
  t = t.replace(/[-–—]/g, ", ");

  // Horarios: "09:00" → "9 en punto", "18:30" → "6 y media", "07:45" → "7 horas 45 minutos"
  t = t.replace(/\b(\d{1,2}):(\d{2})\b/g, (_m, h: string, m: string) => {
    const hour = String(parseInt(h, 10));
    if (m === "00") return `${hour} en punto`;
    if (m === "30") return `${hour} y media`;
    return `${hour} horas ${parseInt(m, 10)} minutos`;
  });

  t = t.replace(/(\d+)\s*[*x×]\s*(\d+)/g, "$1 por $2"); // 2x1, 3*2
  t = t.replace(/(\d+(?:\.\d+)?)\s*%/g, "$1 por ciento");
  t = t.replace(/&/g, " y ");
  t = t.replace(/\+/g, " más ");
  t = t.replace(/★/g, " estrellas ");
  t = t.replace(/[☆✦✧·•]/g, ", ");
  // Unidades abreviadas → palabra completa
  t = t.replace(/\bkg\b/gi, "kilos")
    .replace(/\blts?\b/gi, "litros")
    .replace(/\bpzas?\b/gi, "piezas")
    .replace(/\bdoc\b/gi, "docena")
    .replace(/\bpaq\b/gi, "paquete");
  // "por kilos" → "por kilo" (unidad singular tras "por")
  t = t.replace(/\bpor (kilos|litros|piezas|docenas|paquetes|cajas|gramos)\b/gi,
    (_m, u: string) => `por ${u.replace(/s$/i, "")}`,
  );
  t = t.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, "");

  // Saltos de línea → pausa; dos puntos y punto y coma → coma
  t = t.replace(/\n+/g, ". ");
  t = t.replace(/[:;]/g, ",");
  // Signos que Magpie deletrea: comillas, paréntesis, corchetes, llaves, <>, |, \, _, ^, ~, =, flechas
  t = t.replace(/["'“”‘’()\[\]{}<>|\\/^_~=→⇒➜←↔]/g, " ");
  t = t.replace(/…/g, ".");
  t = t.replace(/\s+/g, " ").trim();

  // Limpiar restos: puntos dobles, comas dobles, espacio antes de puntuación
  t = t.replace(/\.{2,}/g, ".");
  t = t.replace(/,\s*,+/g, ",");
  t = t.replace(/\s+([.,!?])/g, "$1");

  return t.slice(0, 600);
}

/**
 * Lee la respuesta del asistente y resuelve cuando TERMINA de hablar
 * (o se interrumpe), para que el modo manos libres sepa cuándo volver a escuchar.
 */
export function speakAssistant(text: string, opts: { rate?: number } = {}): Promise<void> {
  stopSpeakingAudio();
  const clean = toSpeakable(text);
  if (!clean) return Promise.resolve();
  const rate = opts.rate ?? 1;

  return new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      if (currentDone === finish) currentDone = null;
      resolve();
    };
    currentDone = finish;

    const fallback = () => {
      if (settled) return;
      browserSpeak(clean, { lang: "es-MX", rate, pitch: BROWSER_YOUTH_PITCH }, finish);
    };

    fetch("/api/v1/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: clean }),
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(`tts ${res.status}`);
        // Canelito es un cachorro: la voz del servicio es de adulto, la subimos de tono sin acelerarla.
        const blob = await youthfulVoice(await res.blob());
        if (settled) return; // se interrumpió mientras llegaba el audio
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        audio.playbackRate = rate;
        currentAudio = audio;
        audio.onended = () => {
          URL.revokeObjectURL(url);
          if (currentAudio === audio) currentAudio = null;
          finish();
        };
        audio.onerror = () => {
          URL.revokeObjectURL(url);
          if (currentAudio === audio) currentAudio = null;
          fallback();
        };
        await audio.play();
      })
      .catch(fallback);
  });
}
