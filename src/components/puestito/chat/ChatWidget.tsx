"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { X, Send, Mic, MicOff, Volume2, VolumeX } from "lucide-react";
import { apiFetch } from "@/lib/fetch";
import { isSpeechRecognitionSupported, createRecognizer, speakAssistant, stopSpeakingAudio } from "@/modules/voice/conversation";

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
      if (linkMatch) {
        parts.push(
          <a key={key++} href={linkMatch[2]} target="_blank" rel="noopener noreferrer" className="text-[#B75D29] underline underline-offset-2">
            {linkMatch[1]}
          </a>,
        );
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
  const recognizerRef = useRef<ReturnType<typeof createRecognizer>>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [speechSupported, setSpeechSupported] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setSpeechSupported(isSpeechRecognitionSupported()), 0);
    return () => clearTimeout(t);
  }, []);

  function openChat() {
    setOpen(true);
    if (messages.length === 0) {
      setMessages([{ role: "assistant", content: WELCOME[context].text, suggestions: WELCOME[context].suggestions }]);
    }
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

  function startListening() {
    if (listening) { stopListening(); return; }
    stopSpeakingAudio();
    const rec = createRecognizer({
      onInterim: (text) => setInterim(text),
      onFinal: (text) => {
        setListening(false);
        setInterim("");
        recognizerRef.current = null;
        send(text);
      },
      onEnd: () => {
        setListening(false);
        setInterim("");
        recognizerRef.current = null;
      },
      onError: () => {
        setListening(false);
        setInterim("");
        recognizerRef.current = null;
      },
    });
    if (!rec) return;
    recognizerRef.current = rec;
    setListening(true);
  }

  async function send(text: string) {
    const trimmed = text.trim();
    if (!trimmed || busy) return;
    setInput("");
    stopSpeakingAudio();
    const userMsg: ChatMessage = { role: "user", content: trimmed };
    setMessages((m) => [...m, userMsg]);
    setBusy(true);

    const history = messages
      .filter((m) => m.role !== "assistant" || m.content)
      .slice(-6)
      .map((m) => ({ role: m.role, content: m.content }));

    try {
      const res = await apiFetch("/api/v1/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: trimmed, context, history }),
      });
      const json = await res.json();
      let replyText = "";
      if (json.ok) {
        replyText = json.data.reply;
        setMessages((m) => [...m, {
          role: "assistant",
          content: replyText,
          suggestions: json.data.suggestions,
          actions: json.data.actions,
        }]);
      } else {
        replyText = json.error ?? "No pude responder. Intenta de nuevo.";
        setMessages((m) => [...m, { role: "assistant", content: replyText }]);
      }
      // Respuesta por voz (Magpie TTS) si el modo voz está activo
      if (voiceOn && replyText) speakAssistant(replyText);
    } catch {
      const errText = "Error de conexión. Revisa tu internet e intenta de nuevo.";
      setMessages((m) => [...m, { role: "assistant", content: errText }]);
      if (voiceOn) speakAssistant(errText);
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
            className="max-w-[min(76vw,250px)] rounded-2xl rounded-br-md border border-[#E7D8D1] bg-white px-3.5 py-2 text-xs font-semibold leading-snug text-[#4A3B2A] shadow-lg shadow-[#4A3B2A]/10"
          >
            ¡Hola! Soy Canelito, tu chatbot de Puestito 🐾
          </div>
          <button
            type="button"
            onClick={openChat}
            aria-label="Abrir el chatbot de Canelito"
            className="canelito-float h-20 w-20 overflow-hidden rounded-[1.75rem] border-2 border-white bg-[#F7DCCB] shadow-xl shadow-[#B75D29]/30 transition hover:scale-110 active:scale-95 md:h-24 md:w-24"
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
        <div className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] right-2 z-50 flex h-[min(70dvh,600px)] max-h-[calc(100dvh-6rem)] w-[calc(100vw-1rem)] max-w-[400px] flex-col overflow-hidden rounded-3xl border border-[#E4D8C3] bg-white shadow-2xl md:bottom-6 md:right-4 md:h-[min(75vh,600px)] md:w-[min(94vw,400px)]">
          {/* Header */}
          <div className="flex items-center gap-3 bg-[#302D24] px-4 py-3 text-white">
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
                {listening ? "Escuchando…" : voiceOn ? "En línea · responde con voz" : "En línea · responde al instante"}
              </p>
            </div>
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
          <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto bg-[#F7F0E4] px-4 py-4">
            {messages.map((m, i) => (
              <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed shadow-sm ${
                    m.role === "user"
                      ? "rounded-br-md bg-[#B75D29] text-white"
                      : "rounded-bl-md border border-[#E4D8C3] bg-white text-[#302D24]"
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
                          className="rounded-full border border-[#B75D29]/30 bg-[#F3E9D7] px-2.5 py-1 text-[11px] font-medium text-[#302D24] transition hover:bg-[#B75D29]/10 disabled:opacity-50"
                        >
                          {s}
                        </button>
                      ))}
                      {m.actions?.map((a) => (
                        <Link
                          key={a.href}
                          href={a.href}
                          className="rounded-full bg-[#B75D29] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-[#302D24]"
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
                <div className="flex items-center gap-1.5 rounded-2xl rounded-bl-md border border-[#E4D8C3] bg-white px-4 py-3 shadow-sm">
                  {[0, 1, 2].map((d) => (
                    <span
                      key={d}
                      className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#B75D29]"
                      style={{ animationDelay: `${d * 120}ms` }}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Input */}
          <form
            className="border-t border-[#E4D8C3] bg-white p-3"
            onSubmit={(e) => { e.preventDefault(); send(input); }}
          >
            {listening && interim && (
              <p className="mb-2 rounded-xl bg-[#F3E9D7] px-3 py-1.5 text-xs text-[#302D24]">
                🎙️ {interim}
              </p>
            )}
            <div className="flex items-center gap-2">
              {speechSupported && (
                <button
                  type="button"
                  onClick={startListening}
                  disabled={busy}
                  aria-label={listening ? "Detener escucha" : "Hablar con el asistente"}
                  title={listening ? "Detener" : "Hablar"}
                  className={`grid h-10 w-10 shrink-0 place-items-center rounded-full border transition active:scale-95 disabled:opacity-40 ${
                    listening
                      ? "animate-pulse border-[#D94B4B]/30 bg-[#D94B4B]/10 text-[#D94B4B]"
                      : "border-[#E4D8C3] bg-[#F7F0E4] text-[#B75D29] hover:bg-[#F3E9D7]"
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
                maxLength={500}
                className="flex-1 rounded-full border border-[#E4D8C3] bg-[#F7F0E4] px-4 py-2.5 text-sm text-[#302D24] placeholder:text-[#6E675A]/70 focus:border-[#B75D29] focus:outline-none focus:ring-2 focus:ring-[#B75D29]/20"
              />
              <button
                type="submit"
                disabled={!input.trim() || busy}
                aria-label="Enviar mensaje"
                className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#B75D29] text-white transition hover:bg-[#302D24] disabled:opacity-40 active:scale-95"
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
