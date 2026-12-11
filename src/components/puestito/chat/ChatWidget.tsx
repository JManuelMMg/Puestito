"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { X, Send, Mic, MicOff, Volume2, VolumeX, Headphones, RotateCcw, Gauge } from "lucide-react";
import { apiFetch } from "@/lib/fetch";
import {
  isSpeechRecognitionSupported,
  createRecognizer,
  speakAssistant,
  stopSpeakingAudio,
  recognitionErrorMessage,
  loadVoicePrefs,
  saveVoicePrefs,
  type ChatVoicePrefs,
} from "@/modules/voice/conversation";

const RATES: { value: number; label: string }[] = [
  { value: 0.85, label: "Lenta" },
  { value: 1, label: "Normal" },
  { value: 1.2, label: "Rápida" },
];

/** Solo rutas internas de Puestito: el chat nunca manda fuera de la app. */
function isInternal(href: string) {
  return href.startsWith("/") && !href.startsWith("//") && !href.includes("\\");
}

const storageKey = (context: string) => `puestito.chat.${context}`;

export type ChatContext = "storefront" | "seller" | "admin";

interface ChatAction {
  label: string;
  href: string;
}

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  suggestions?: string[];
  actions?: ChatAction[];
}

function loadHistory(context: string): ChatMessage[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.sessionStorage.getItem(storageKey(context));
    const parsed = raw ? (JSON.parse(raw) as ChatMessage[]) : [];
    return Array.isArray(parsed) ? parsed.slice(-40) : [];
  } catch {
    return [];
  }
}

const WELCOME: Record<ChatContext, { text: string; suggestions: string[] }> = {
  storefront: {
    text: "¡Hola! Soy Canelito, la mascota y asistente de Puestito 🐾 Puedo ayudarte a buscar productos, comparar precios, ver promociones y encontrar puestos. ¿Qué se te antoja?",
    suggestions: ["¿Qué promociones hay?", "Buscar aguacate", "¿Qué mercados hay?", "¿A qué hora abren?"],
  },
  seller: {
    text: "¡Hola! Soy Canelito, tu asistente de Puestito 🐾 Puedo decirte cómo van tus ventas, qué se te está acabando, tu caja y tus pedidos. ¿Qué necesitas?",
    suggestions: ["¿Cuánto vendí hoy?", "¿Qué se me está acabando?", "¿Cómo va mi caja?", "¿Tengo pedidos nuevos?"],
  },
  admin: {
    text: "¡Hola! Soy Canelito, el asistente de Puestito para administradores 🐾 Puedo darte el resumen general, mercados, puestos y ventas. ¿Qué necesitas?",
    suggestions: ["Resumen general", "¿Qué mercados hay?", "¿Cuánto se vendió hoy?"],
  },
};

const TITLES: Record<ChatContext, string> = {
  storefront: "Canelito · Asistente Puestito",
  seller: "Canelito · Asistente de tu puesto",
  admin: "Canelito · Asistente de administración",
};

function renderInline(text: string): React.ReactNode[] {
  // Markdown-lite: **negrita** y [texto](url)
  const parts: React.ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/g;
  let last = 0;
  let key = 0;
  for (const m of text.matchAll(regex)) {
    const idx = m.index ?? 0;
    if (idx > last) parts.push(text.slice(last, idx));
    const token = m[0];
    if (token.startsWith("**")) {
      parts.push(<strong key={key++} className="font-semibold">{token.slice(2, -2)}</strong>);
    } else {
      const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (linkMatch && isInternal(linkMatch[2])) {
        parts.push(
          <Link key={key++} href={linkMatch[2]} className="text-[#168653] underline underline-offset-2">
            {linkMatch[1]}
          </Link>,
        );
      } else if (linkMatch) {
        parts.push(linkMatch[1]); // enlaces externos: solo el texto
      }
    }
    last = idx + token.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

function BotText({ text }: { text: string }) {
  const blocks = text.split("\n");
  return (
    <div className="space-y-1">
      {blocks.map((line, i) => (
        <p key={i} className={i === 0 ? "" : ""}>{renderInline(line) || "\u00A0"}</p>
      ))}
    </div>
  );
}

export function ChatWidget({ context }: { context: ChatContext }) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [voiceOn, setVoiceOn] = useState(true);
  const [prefs, setPrefs] = useState<ChatVoicePrefs>({ rate: 1, handsFree: false });
  const [micNotice, setMicNotice] = useState<string | null>(null);
  const router = useRouter();
  const handsFreeRef = useRef(false);
  const silentTurnsRef = useRef(0);
  const recognizerRef = useRef<ReturnType<typeof createRecognizer>>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [speechSupported, setSpeechSupported] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setSpeechSupported(isSpeechRecognitionSupported());
      const loaded = loadVoicePrefs();
      setPrefs(loaded);
      handsFreeRef.current = loaded.handsFree;
      setMessages(loadHistory(context));
    }, 0);
    return () => clearTimeout(t);
  }, [context]);

  // La conversación sigue disponible al cambiar de pantalla (solo en esta pestaña).
  useEffect(() => {
    try {
      if (messages.length) window.sessionStorage.setItem(storageKey(context), JSON.stringify(messages.slice(-40)));
    } catch {
      /* almacenamiento no disponible */
    }
  }, [messages, context]);

  function updatePrefs(next: ChatVoicePrefs) {
    setPrefs(next);
    handsFreeRef.current = next.handsFree;
    saveVoicePrefs(next);
  }

  function openChat() {
    setOpen(true);
    if (messages.length === 0) {
      setMessages([{ role: "assistant", content: WELCOME[context].text, suggestions: WELCOME[context].suggestions }]);
    }
  }

  function resetChat() {
    stopListening();
    stopSpeakingAudio();
    try {
      window.sessionStorage.removeItem(storageKey(context));
    } catch {
      /* noop */
    }
    setMessages([{ role: "assistant", content: WELCOME[context].text, suggestions: WELCOME[context].suggestions }]);
  }

  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 100);
  }, [open]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, busy]);

  function stopListening() {
    recognizerRef.current?.stop();
    recognizerRef.current = null;
    setListening(false);
    setInterim("");
  }

  function startListening(auto = false) {
    if (listening && !auto) { stopListening(); return; }
    stopSpeakingAudio(); // tocar el micrófono interrumpe a Canelito
    setMicNotice(null);
    let heard = false;
    const rec = createRecognizer({
      onInterim: (text) => setInterim(text),
      onFinal: (text) => {
        heard = true;
        silentTurnsRef.current = 0;
        setListening(false);
        setInterim("");
        recognizerRef.current = null;
        send(text, { spoken: true });
      },
      onEnd: () => {
        setListening(false);
        setInterim("");
        recognizerRef.current = null;
        // Manos libres: si nadie habló dos veces seguidas, deja de escuchar.
        if (!heard && handsFreeRef.current && ++silentTurnsRef.current >= 2) {
          silentTurnsRef.current = 0;
          setMicNotice("Manos libres en pausa: toca el micrófono para seguir.");
        }
      },
      onError: (error) => {
        setListening(false);
        setInterim("");
        recognizerRef.current = null;
        const msg = recognitionErrorMessage(error);
        if (msg) setMicNotice(msg);
      },
    });
    if (!rec) return;
    recognizerRef.current = rec;
    setListening(true);
  }

  async function send(text: string, opts: { spoken?: boolean } = {}) {
    const trimmed = text.trim();
    if (!trimmed || busy) return;
    setMicNotice(null);
    setInput("");
    stopSpeakingAudio();
    const userMsg: ChatMessage = { role: "user", content: trimmed };
    setMessages((m) => [...m, userMsg]);
    setBusy(true);

    const history = messages
      .filter((m) => m.role !== "assistant" || m.content)
      .slice(-10)
      .map((m) => ({ role: m.role, content: m.content.slice(0, 2000) }));

    try {
      const res = await apiFetch("/api/v1/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: trimmed, context, history }),
      });
      const json = await res.json();
      let replyText = "";
      let navigateTo: string | null = null;
      if (json.ok) {
        replyText = json.data.reply;
        const actions = ((json.data.actions ?? []) as ChatAction[]).filter((a) => isInternal(a.href));
        if (typeof json.data.navigate === "string" && isInternal(json.data.navigate)) {
          navigateTo = json.data.navigate;
        }
        setMessages((m) => [...m, {
          role: "assistant",
          content: replyText,
          suggestions: json.data.suggestions,
          actions,
        }]);
      } else {
        replyText = json.error ?? "No pude responder. Intenta de nuevo.";
        setMessages((m) => [...m, { role: "assistant", content: replyText }]);
      }
      setBusy(false);
      // "Llévame a…": navega dentro de la app; el chat sigue abierto con su historial.
      if (navigateTo) router.push(navigateTo);
      // Respuesta por voz (Magpie TTS) y, en manos libres, vuelve a escuchar al terminar.
      if (voiceOn && replyText) {
        await speakAssistant(replyText, { rate: prefs.rate });
        if (handsFreeRef.current && (opts.spoken || prefs.handsFree) && silentTurnsRef.current < 2) {
          startListening(true);
        }
      }
    } catch {
      const errText = "Error de conexión. Revisa tu internet e intenta de nuevo.";
      setMessages((m) => [...m, { role: "assistant", content: errText }]);
      setBusy(false);
      if (voiceOn) speakAssistant(errText, { rate: prefs.rate });
    } finally {
      setBusy(false);
    }
  }

  // Limpiar al cerrar (solo sistemas externos; el estado se resetea en closeChat)
  useEffect(() => {
    if (!open) {
      recognizerRef.current?.abort();
      recognizerRef.current = null;
      stopSpeakingAudio();
    }
  }, [open]);

  function closeChat() {
    recognizerRef.current?.abort();
    recognizerRef.current = null;
    setListening(false);
    setInterim("");
    stopSpeakingAudio();
    setOpen(false);
  }

  return (
    <>
      {/* Botón flotante */}
      {!open && (
        <div className="fixed bottom-20 right-4 z-50 flex flex-col items-end gap-2 md:bottom-6">
          <div
            role="status"
            className="max-w-[min(76vw,250px)] rounded-2xl rounded-br-md border border-[#E7D8D1] bg-white px-3.5 py-2 text-xs font-semibold leading-snug text-[#603D31] shadow-lg shadow-[#603D31]/10"
          >
            ¡Hola! Soy Canelito, tu chatbot de Puestito 🐾
          </div>
          <button
            type="button"
            onClick={openChat}
            aria-label="Abrir el chatbot de Canelito"
            className="canelito-float h-20 w-20 overflow-hidden rounded-[1.75rem] border-2 border-white bg-[#F7DCCB] shadow-xl shadow-[#168653]/30 transition hover:scale-110 active:scale-95 md:h-24 md:w-24"
          >
            <Image
              src="/image/canelito-avatar.png"
              alt="Canelito, chatbot de Puestito"
              width={320}
              height={320}
              unoptimized
              className="h-full w-full object-cover"
            />
          </button>
        </div>
      )}

      {/* Panel */}
      {open && (
        <div className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] right-2 z-50 flex h-[min(70dvh,600px)] max-h-[calc(100dvh-6rem)] w-[calc(100vw-1rem)] max-w-[400px] flex-col overflow-hidden rounded-3xl border border-[#E4E9E6] bg-white shadow-2xl md:bottom-6 md:right-4 md:h-[min(75vh,600px)] md:w-[min(94vw,400px)]">
          {/* Header */}
          <div className="flex items-center gap-3 bg-[#105C3B] px-4 py-3 text-white">
            <span className="h-9 w-9 shrink-0 overflow-hidden rounded-full border border-white/40 bg-[#F7DCCB]">
              <Image
                src="/image/canelito-reference-cutout.png"
                alt="Canelito"
                width={36}
                height={36}
                className="h-full w-full object-cover"
              />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold">{TITLES[context]}</p>
              <p className="text-[11px] text-white/70">
                {listening
                  ? "Escuchando…"
                  : prefs.handsFree && voiceOn
                    ? "Manos libres · habla cuando quieras"
                    : voiceOn
                      ? "En línea · responde con voz"
                      : "En línea · responde al instante"}
              </p>
            </div>
            <button
              type="button"
              onClick={resetChat}
              aria-label="Empezar una conversación nueva"
              title="Nueva conversación"
              className="grid h-8 w-8 place-items-center rounded-full text-white/80 hover:bg-white/10"
            >
              <RotateCcw size={16} />
            </button>
            <button
              type="button"
              onClick={() => { setVoiceOn((v) => { if (v) stopSpeakingAudio(); return !v; }); }}
              aria-label={voiceOn ? "Desactivar respuestas de voz" : "Activar respuestas de voz"}
              title={voiceOn ? "Silenciar voz" : "Activar voz"}
              className="grid h-8 w-8 place-items-center rounded-full text-white/80 hover:bg-white/10"
            >
              {voiceOn ? <Volume2 size={17} /> : <VolumeX size={17} />}
            </button>
            <button
              type="button"
              onClick={closeChat}
              aria-label="Cerrar asistente"
              className="grid h-8 w-8 place-items-center rounded-full text-white/80 hover:bg-white/10"
            >
              <X size={18} />
            </button>
          </div>

          {/* Mensajes */}
          <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto bg-[#F7F9F7] px-4 py-4">
            {messages.map((m, i) => (
              <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed shadow-sm ${
                    m.role === "user"
                      ? "rounded-br-md bg-[#168653] text-white"
                      : "rounded-bl-md border border-[#E4E9E6] bg-white text-[#17221C]"
                  }`}
                >
                  {m.role === "user" ? m.content : <BotText text={m.content} />}

                  {m.role === "assistant" && (m.suggestions?.length || m.actions?.length) ? (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {m.suggestions?.map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => send(s)}
                          disabled={busy}
                          className="rounded-full border border-[#168653]/30 bg-[#E8F5EE] px-2.5 py-1 text-[11px] font-medium text-[#105C3B] transition hover:bg-[#168653]/10 disabled:opacity-50"
                        >
                          {s}
                        </button>
                      ))}
                      {m.actions?.map((a) => (
                        <Link
                          key={a.href}
                          href={a.href}
                          className="rounded-full bg-[#168653] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-[#105C3B]"
                        >
                          {a.label}
                        </Link>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>
            ))}

            {busy && (
              <div className="flex justify-start">
                <div className="flex items-center gap-1.5 rounded-2xl rounded-bl-md border border-[#E4E9E6] bg-white px-4 py-3 shadow-sm">
                  {[0, 1, 2].map((d) => (
                    <span
                      key={d}
                      className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#168653]"
                      style={{ animationDelay: `${d * 120}ms` }}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Input */}
          <form
            className="border-t border-[#E4E9E6] bg-white p-3"
            onSubmit={(e) => { e.preventDefault(); send(input); }}
          >
            {voiceOn && (
              <div className="mb-2 flex items-center gap-1.5 text-[11px]">
                {speechSupported && (
                  <button
                    type="button"
                    onClick={() => {
                      const next = { ...prefs, handsFree: !prefs.handsFree };
                      updatePrefs(next);
                      silentTurnsRef.current = 0;
                      if (next.handsFree && !listening && !busy) startListening(true);
                      if (!next.handsFree) stopListening();
                    }}
                    aria-pressed={prefs.handsFree}
                    title="Conversa por voz sin tocar la pantalla"
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-semibold transition ${
                      prefs.handsFree
                        ? "border-[#168653] bg-[#168653] text-white"
                        : "border-[#E4E9E6] bg-[#F7F9F7] text-[#68756D] hover:text-[#168653]"
                    }`}
                  >
                    <Headphones size={12} /> Manos libres
                  </button>
                )}
                <span className="ml-auto inline-flex items-center gap-1 text-[#68756D]">
                  <Gauge size={12} /> Voz:
                </span>
                {RATES.map((r) => (
                  <button
                    key={r.value}
                    type="button"
                    onClick={() => updatePrefs({ ...prefs, rate: r.value })}
                    aria-pressed={prefs.rate === r.value}
                    className={`rounded-full px-2 py-0.5 font-semibold transition ${
                      prefs.rate === r.value ? "bg-[#E8F5EE] text-[#105C3B]" : "text-[#68756D] hover:text-[#168653]"
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            )}
            {micNotice && (
              <p className="mb-2 rounded-xl bg-amber-50 px-3 py-1.5 text-xs text-amber-900">{micNotice}</p>
            )}
            {listening && interim && (
              <p className="mb-2 rounded-xl bg-[#E8F5EE] px-3 py-1.5 text-xs text-[#105C3B]">
                🎙️ {interim}
              </p>
            )}
            <div className="flex items-center gap-2">
              {speechSupported && (
                <button
                  type="button"
                  onClick={() => startListening()}
                  disabled={busy}
                  aria-label={listening ? "Detener escucha" : "Hablar con el asistente"}
                  title={listening ? "Detener" : "Hablar"}
                  className={`grid h-10 w-10 shrink-0 place-items-center rounded-full border transition active:scale-95 disabled:opacity-40 ${
                    listening
                      ? "animate-pulse border-[#D94B4B]/30 bg-[#D94B4B]/10 text-[#D94B4B]"
                      : "border-[#E4E9E6] bg-[#F7F9F7] text-[#168653] hover:bg-[#E8F5EE]"
                  }`}
                >
                  {listening ? <MicOff size={17} /> : <Mic size={17} />}
                </button>
              )}
              <input
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={listening ? "Escuchando… habla ahora" : speechSupported ? "Escribe o toca el micrófono…" : "Escribe tu pregunta…"}
                maxLength={800}
                className="flex-1 rounded-full border border-[#E4E9E6] bg-[#F7F9F7] px-4 py-2.5 text-sm text-[#17221C] placeholder:text-[#68756D]/70 focus:border-[#168653] focus:outline-none focus:ring-2 focus:ring-[#168653]/20"
              />
              <button
                type="submit"
                disabled={!input.trim() || busy}
                aria-label="Enviar mensaje"
                className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#168653] text-white transition hover:bg-[#105C3B] disabled:opacity-40 active:scale-95"
              >
                <Send size={16} />
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
