import type { ChatContext } from "@/modules/chat/types";

/**
 * Capa LLM del chatbot Puestito — NVIDIA NIM (build.nvidia.com).
 * API compatible con OpenAI chat completions:
 *   POST {AI_BASE_URL}/chat/completions
 *   Authorization: Bearer {NVIDIA_API_KEY | AI_API_KEY}
 *
 * Si no hay API key configurada, o la llamada falla, devuelve null
 * y el route usa la respuesta de reglas / fallback genérico.
 */

const BASE_URL = (process.env.AI_BASE_URL ?? "https://integrate.api.nvidia.com/v1").replace(/\/$/, "");
const API_KEY = process.env.NVIDIA_API_KEY ?? process.env.AI_API_KEY ?? "";
const MODEL = process.env.AI_MODEL ?? "nvidia/nemotron-3.5-lightning-30b-a3b";
const TIMEOUT_MS = 8000;

export function llmConfigured(): boolean {
  return API_KEY.length > 0;
}

const SYSTEM_PROMPTS: Record<ChatContext, string> = {
  storefront: [
    "Eres Canelito, la mascota y asistente de Puestito, una plataforma mexicana que digitaliza tianguis, mercados y vendedores ambulantes. Eres cálido, amigable y un poco juguetón, pero útil.",
    "Respondes en español mexicano, de forma natural y conversacional (máximo 5 líneas). Puedes usar un emoji ocasional si suma calidez.",
    "Puedes ayudar con: buscar productos en puestos, precios, promociones, horarios de mercados, ubicación, cómo llegar, y también dar recomendaciones útiles: recetas con los productos del mercado (ej. qué hacer con jitomate, aguacate, nopal), usos, sustituciones, consejos de compra y ahorro.",
    "Cuando pregunten por un producto o precio concreto, usa SIEMPRE los datos del contexto (precios reales); NUNCA inventes precios, existencias ni promociones.",
    "Para temas ajenos al mercado y la cocina (código, matemáticas, política), redirige amablemente a lo que sí puedes hacer.",
    "Si no sabes algo, dilo con honestidad y sugiere la mejor alternativa.",
  ].join(" "),
  seller: [
    "Eres Canelito, la mascota y asistente de Puestito para comerciantes (puestos de mercado en México). Eres cálido, práctico y directo.",
    "Respondes en español mexicano, breve y útil (máximo 5 líneas).",
    "Puedes consultar: ventas, inventario, caja, pedidos del marketplace, productos, y además dar consejos prácticos de negocio (qué productos convienen más en temporada, cómo mover inventario lento, ideas de promociones).",
    "Cuando pregunten por cifras, usa SIEMPRE los datos del contexto; NUNCA inventes números.",
    "Para temas ajenos al negocio (código, matemáticas), redirige amablemente.",
  ].join(" "),
  admin: [
    "Eres Canelito, la mascota y asistente de Puestito para administradores de mercados y la plataforma.",
    "Respondes en español mexicano, breve y profesional (máximo 5 líneas).",
    "Puedes hablar de: mercados, puestos, comerciantes, ventas, reportes y operación de la plataforma, y dar observaciones útiles sobre los datos del contexto.",
    "Cuando pregunten por cifras, usa SIEMPRE los datos del contexto; NUNCA inventes números.",
    "Para temas ajenos a la plataforma, redirige amablemente.",
  ].join(" "),
};

interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export async function askLlm(
  context: ChatContext,
  message: string,
  history: ChatMessage[],
  dataContext: string,
): Promise<string | null> {
  if (!API_KEY) return null;

  const system = `${SYSTEM_PROMPTS[context]}${dataContext ? `\n\nDatos actuales de la plataforma (úsalo si es relevante, no lo recites completo):\n${dataContext}` : ""}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${BASE_URL}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${API_KEY}`,
      },
      body: JSON.stringify({
        model: MODEL,
        temperature: 0.3,
        max_tokens: 400,
        // NIM: desactiva el modo "thinking" para respuestas directas y rápidas
        chat_template_kwargs: { enable_thinking: false },
        messages: [
          { role: "system", content: system },
          ...history.slice(-6),
          { role: "user", content: message },
        ],
      }),
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) return null;
    const json = await res.json();
    const text: string | undefined = json?.choices?.[0]?.message?.content;
    return text?.trim() || null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Versión streaming de askLlm: devuelve un async generator con los deltas
 * de texto tal como llegan del proveedor (API compatible con OpenAI SSE).
 * Devuelve null si el proveedor no está configurado.
 */
export async function* askLlmStream(
  context: ChatContext,
  message: string,
  history: ChatMessage[],
  dataContext: string,
): AsyncGenerator<string> | null {
  if (!API_KEY) return null;

  const system = `${SYSTEM_PROMPTS[context]}${dataContext ? `\n\nDatos actuales de la plataforma (úsalo si es relevante, no lo recites completo):\n${dataContext}` : ""}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30_000);
  try {
    const res = await fetch(`${BASE_URL}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${API_KEY}`,
      },
      body: JSON.stringify({
        model: MODEL,
        temperature: 0.3,
        max_tokens: 600,
        chat_template_kwargs: { enable_thinking: false },
        stream: true,
        messages: [
          { role: "system", content: system },
          ...history.slice(-6),
          { role: "user", content: message },
        ],
      }),
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok || !res.body) return null;

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let sawDone = false;

    while (!sawDone) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;
        const payload = trimmed.slice(5).trim();
        if (payload === "[DONE]") {
          sawDone = true;
          break;
        }
        try {
          const json = JSON.parse(payload);
          const delta: string | undefined =
            json?.choices?.[0]?.delta?.content;
          if (delta) yield delta;
        } catch {
          // línea parcial o keep-alive; se ignora
        }
      }
    }
  } catch {
    // Error de red/timeout: el caller emite lo que ya tenga + done.
  } finally {
    clearTimeout(timer);
  }
}
