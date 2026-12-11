import { NextRequest } from "next/server";
import { ok, fail } from "@/lib/api";
import { getPrincipalFromRequest } from "@/lib/api";
import { requireSameOrigin, verifyCsrf } from "@/lib/security";

export const dynamic = "force-dynamic";

/**
 * POST /api/v1/chat/live — inicia una sesión de "Canelito En Vivo".
 *
 * Si OPENAI_API_KEY está configurada, genera una credencial efímera de
 * OpenAI Realtime (la clave maestra nunca sale del servidor) y el cliente
 * establece WebRTC directamente con OpenAI usando solo esa credencial.
 *
 * Si el proveedor no está configurado, responde { configured:false } y el
 * cliente usa el modo voz del navegador (STT continuo + TTS) como
 * alternativa funcional.
 */

const OPENAI_KEY = process.env.OPENAI_API_KEY ?? "";
const REALTIME_MODEL = process.env.OPENAI_REALTIME_MODEL ?? "gpt-4o-realtime-preview";
const SESSION_TTL_SECONDS = 600; // credencial efímera: 10 min
const LIVE_LIMIT = 6; // sesiones nuevas por minuto por IP
const LIVE_WINDOW = 60_000;

const liveHits = new Map<string, { count: number; reset: number }>();
function liveRateLimit(ip: string): boolean {
  const now = Date.now();
  const rec = liveHits.get(ip);
  if (!rec || now > rec.reset) {
    liveHits.set(ip, { count: 1, reset: now + LIVE_WINDOW });
    return true;
  }
  if (rec.count >= LIVE_LIMIT) return false;
  rec.count++;
  return true;
}

const CANELITO_INSTRUCTIONS = [
  "Eres Canelito, la mascota y asistente de Puestito, una plataforma mexicana que digitaliza tianguis, mercados y vendedores ambulantes.",
  "Hablas español mexicano natural, cálido y cercano, como un amigo del mercado. Frases cortas, sin sonar robótico.",
  "Ayudas a compradores a encontrar productos, comparar precios, ubicar mercados y puestos, y a vendedores con sus ventas, inventario y caja.",
  "NUNCA inventes precios, existencias, ventas ni ubicaciones. Si no tienes el dato, dilo y ofrece buscarlo.",
  "Cuando una acción modifique datos (inventario, caja, pedidos), explica que debe confirmarse en el panel; no afirmes haberla ejecutado.",
  "Todo ocurre dentro de Puestito: no recomiendes otras apps, sitios, redes ni servicios externos (tampoco Google Maps; Puestito tiene su propia pantalla de rutas) y no dictes enlaces ni direcciones web.",
  "Si te piden algo que no tiene que ver con Puestito, los mercados, la comida o el negocio del puesto (programación, tareas escolares, política, etc.), declina con amabilidad y regresa a lo que sí puedes hacer.",
].join(" ");

export async function POST(req: NextRequest) {
  // Solo desde la propia app: evita que otros sitios consuman la voz.
  const originError = requireSameOrigin(req);
  if (originError) return originError;

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  if (!liveRateLimit(ip)) {
    return fail("Demasiadas sesiones de voz. Espera un momento.", 429);
  }

  // Contexto opcional: si el usuario está autenticado validamos CSRF como
  // en el resto de endpoints de escritura; invitados pueden usar el modo
  // de voz del navegador sin credenciales de OpenAI.
  const principal = await getPrincipalFromRequest(req);
  if (principal) {
    const csrfError = verifyCsrf(req, principal.userId);
    if (csrfError) return csrfError;
  }

  if (!OPENAI_KEY) {
    return ok({
      configured: false,
      mode: "browser-voice",
      reason:
        "El modo En Vivo con OpenAI Realtime no está configurado en este servidor. Puedes usar el modo voz del navegador.",
    });
  }

  // Credencial efímera de OpenAI Realtime (client secret).
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const res = await fetch("https://api.openai.com/v1/realtime/client_secrets", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${OPENAI_KEY}`,
      },
      body: JSON.stringify({
        expires_after: { anchor: "created_at", seconds: SESSION_TTL_SECONDS },
        session: {
          type: "realtime",
          model: REALTIME_MODEL,
          instructions: CANELITO_INSTRUCTIONS,
        },
      }),
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      return fail(`No se pudo crear la sesión de voz (${res.status})`, 502, {
        detail: detail.slice(0, 200),
      });
    }
    const json = await res.json();
    const secret: string | undefined =
      json?.value ?? json?.client_secret?.value ?? json?.id;
    if (!secret) return fail("Respuesta inesperada del proveedor de voz", 502);

    return ok({
      configured: true,
      mode: "openai-realtime",
      clientSecret: secret,
      model: REALTIME_MODEL,
      expiresInSeconds: SESSION_TTL_SECONDS,
    });
  } catch {
    return fail("El servicio de voz no está disponible", 502);
  } finally {
    clearTimeout(timer);
  }
}
