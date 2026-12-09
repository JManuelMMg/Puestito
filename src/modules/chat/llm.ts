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
    "Eres el asistente de Puestito, una plataforma mexicana que digitaliza tianguis, mercados y vendedores ambulantes.",
    "Respondes en español mexicano, de forma cálida, breve y directa (máximo 4 líneas).",
    "Solo puedes hablar de: buscar productos en puestos, precios, promociones, horarios de mercados, ubicación y cómo llegar.",
    "NUNCA inventes precios, productos ni promociones: si no tienes el dato, di que no lo sabes y sugiere buscar el producto por nombre.",
    "No eres un asistente general: no respondas preguntas de código, matemáticas ni temas ajenos al mercado; redirige amablemente.",
  ].join(" "),
  seller: [
    "Eres el asistente de Puestito para comerciantes (puestos de mercado en México).",
    "Respondes en español mexicano, breve y práctica (máximo 4 líneas).",
    "Solo puedes hablar de: ventas, inventario, caja, pedidos del marketplace, productos y cómo usar el panel del vendedor.",
    "NUNCA inventes cifras: si no tienes el dato en el contexto, di que no lo tienes y sugiere la pantalla correcta del panel.",
    "No eres un asistente general: no respondas preguntas de código, matemáticas ni temas ajenos al negocio; redirige amablemente.",
  ].join(" "),
  admin: [
    "Eres el asistente de Puestito para administradores de mercados y la plataforma.",
    "Respondes en español mexicano, breve y profesional (máximo 4 líneas).",
    "Solo puedes hablar de: mercados, puestos, comerciantes, ventas, reportes y operación de la plataforma.",
    "NUNCA inventes cifras: si no tienes el dato en el contexto, di que no lo tienes.",
    "No eres un asistente general: no respondas preguntas de código, matemáticas ni temas ajenos a la plataforma; redirige amablemente.",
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
