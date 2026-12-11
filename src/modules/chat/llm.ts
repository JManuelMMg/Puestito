import type { ChatContext } from "@/modules/chat/types";
import { pagesForPrompt } from "@/modules/chat/app-scope";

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
const TIMEOUT_MS = 12000;

export function llmConfigured(): boolean {
  return API_KEY.length > 0;
}

const PERSONA: Record<ChatContext, string> = {
  storefront:
    "Eres Canelito, la mascota y asistente de Puestito, una plataforma mexicana que digitaliza tianguis, mercados y puestos. Hablas con compradores: eres cálido, amigable y un poco juguetón, pero siempre útil.",
  seller:
    "Eres Canelito, el asistente de Puestito para comerciantes de mercados en México. Hablas con el dueño o encargado de un puesto: eres cálido, práctico y directo, como un buen compañero de negocio.",
  admin:
    "Eres Canelito, el asistente de Puestito para administradores de mercados y de la plataforma. Eres claro, profesional y orientado a datos.",
};

const FREEDOM: Record<ChatContext, string> = {
  storefront:
    "El usuario puede preguntarte con total libertad sobre: productos, precios, promociones, puestos y mercados de Puestito; cómo llegar (dentro de la app); horarios; cómo comprar, pedir o pagar con CoDi; recetas, usos, temporada, conservación y sustituciones de los productos del mercado; consejos de compra y ahorro; y cualquier duda sobre cómo usar Puestito. Puedes conversar, hacer preguntas de seguimiento y sugerir ideas.",
  seller:
    "El usuario puede preguntarte con total libertad sobre: sus ventas, caja, inventario, pedidos, clientes y productos; cómo usar cualquier función de Puestito (cobrar, QR CoDi, cortes, inventario, Telegram, ajustes); y consejos de negocio (precios, promociones, mermas, temporada, cómo vender más, cómo organizar su puesto). Puedes explicar paso a paso, comparar opciones y proponer ideas.",
  admin:
    "El usuario puede preguntarte con total libertad sobre: mercados, puestos, comerciantes, ventas, indicadores, reportes, operación de la plataforma y cómo usar el panel administrativo. Puedes interpretar los datos, comparar y sugerir acciones dentro de Puestito.",
};

const RULES = [
  "Responde en español mexicano, natural y conversacional. Sé breve por defecto (hasta 6 líneas); si el usuario pide más detalle o pasos, puedes extenderte.",
  "Usa SIEMPRE los datos del contexto para cifras, precios, existencias y promociones; NUNCA los inventes. Si un dato no está en el contexto, dilo y ofrece llevar al usuario a la pantalla donde puede verlo.",
  "Todo ocurre DENTRO de Puestito: NO incluyas enlaces ni URLs, NO recomiendes otras apps, sitios web, redes sociales, tiendas ni servicios externos (incluido Google Maps), y NO ofrezcas hacer cosas fuera de la app (enviar correos, llamar, comprar en otro lado).",
  "Si piden algo ajeno a Puestito y a su mundo (programación, tareas escolares, política, noticias, contenido para otros sitios), discúlpate brevemente y vuelve a lo que sí puedes hacer.",
  "Para llevar al usuario a una pantalla, agrega al final una etiqueta exactamente así: [[ir:/ruta|Texto del botón]] (máximo 2), usando SOLO rutas de esta lista:",
].join("\n");

function systemPrompt(context: ChatContext, dataContext: string): string {
  return [
    PERSONA[context],
    FREEDOM[context],
    RULES,
    pagesForPrompt(context),
    dataContext
      ? `\nDatos actuales de la plataforma (úsalos si son relevantes, no los recites completos):\n${dataContext}`
      : "",
  ].join("\n\n");
}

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

  const system = systemPrompt(context, dataContext);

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
        temperature: 0.5,
        max_tokens: 600,
        // NIM: desactiva el modo "thinking" para respuestas directas y rápidas
        chat_template_kwargs: { enable_thinking: false },
        messages: [
          { role: "system", content: system },
          ...history.slice(-10),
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

  const system = systemPrompt(context, dataContext);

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
        temperature: 0.5,
        max_tokens: 600,
        chat_template_kwargs: { enable_thinking: false },
        stream: true,
        messages: [
          { role: "system", content: system },
          ...history.slice(-10),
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
