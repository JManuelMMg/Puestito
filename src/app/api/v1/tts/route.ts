import { NextRequest } from "next/server";
import { z } from "zod";
import { fail, parseBody } from "@/lib/api";
import { requireSameOrigin } from "@/lib/security";

export const dynamic = "force-dynamic";

/**
 * POST /api/v1/tts — síntesis de voz con NVIDIA Magpie TTS Multilingual.
 * Recibe { text } y devuelve audio WAV (LINEAR_PCM 44100 Hz).
 * La API key vive solo en el servidor (NVIDIA_TTS_API_KEY).
 */

const TTS_BASE =
  process.env.NVIDIA_TTS_BASE_URL ??
  "https://877104f7-e885-42b9-8de8-f6e4c6303969.invocation.api.nvcf.nvidia.com/v1/audio/synthesize";
const TTS_KEY = process.env.NVIDIA_TTS_API_KEY ?? "";
const TTS_VOICE = process.env.NVIDIA_TTS_VOICE ?? "Magpie-Multilingual.ES-US.Ray";
const TTS_LANGUAGE = process.env.NVIDIA_TTS_LANGUAGE ?? "es-US";
const MAX_CHARS = 600;

const ttsSchema = z.object({
  text: z.string().min(1).max(MAX_CHARS),
});

// Rate limit por IP (TTS es costoso)
const ttsHits = new Map<string, { count: number; reset: number }>();
const TTS_LIMIT = 30;
const TTS_WINDOW = 60_000;

function rateLimit(ip: string): boolean {
  const now = Date.now();
  const rec = ttsHits.get(ip);
  if (!rec || now > rec.reset) {
    ttsHits.set(ip, { count: 1, reset: now + TTS_WINDOW });
    return true;
  }
  if (rec.count >= TTS_LIMIT) return false;
  rec.count++;
  return true;
}

export async function POST(req: NextRequest) {
  // La voz solo se genera para la propia app; nada de uso externo del servicio.
  const originError = requireSameOrigin(req);
  if (originError) return originError;
  if (!TTS_KEY) return fail("TTS no configurado", 503);

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  if (!rateLimit(ip)) return fail("Demasiadas solicitudes de voz. Espera un momento.", 429);

  const { data, error } = await parseBody(req, ttsSchema);
  if (error) return error;

  const text = data.text.trim();
  if (!text) return fail("Texto vacío", 422);

  const form = new FormData();
  form.append("text", text);
  form.append("language", TTS_LANGUAGE);
  form.append("voice", TTS_VOICE);
  form.append("encoding", "LINEAR_PCM");
  form.append("sample_rate_hz", "44100");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  try {
    const res = await fetch(TTS_BASE, {
      method: "POST",
      headers: { Authorization: `Bearer ${TTS_KEY}` },
      body: form,
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      return fail(`Error del servicio de voz (${res.status})`, 502, { detail: detail.slice(0, 200) });
    }
    const audio = await res.arrayBuffer();
    return new Response(audio, {
      headers: {
        "Content-Type": "audio/wav",
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") return fail("El servicio de voz tardó demasiado", 504);
    return fail("No se pudo generar el audio", 502);
  } finally {
    clearTimeout(timer);
  }
}
