import { NextRequest } from "next/server";
import { fail, ok, requirePermissionFromRequest } from "@/lib/api";
import { consumeRateLimit, tooManyRequests } from "@/lib/rate-limit";
import { fetchMarketOutlines, type OutlineCandidate } from "@/lib/market-outline";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Resultados recientes por coordenada (4 decimales ≈ 11 m), para no repetir la consulta. */
const cache = new Map<string, { at: number; candidates: OutlineCandidate[] }>();
const TTL_MS = 60 * 60_000;

/**
 * GET /api/v1/markets/outline?lat=..&lng=.. — contornos sugeridos para el mercado
 * (OpenStreetMap). `name` opcional ayuda a encontrarlo. Solo para quien crea o edita mercados.
 */
export async function GET(req: NextRequest) {
  const auth = await requirePermissionFromRequest(req, "market:write");
  if ("response" in auth) return auth.response;

  const lat = Number(req.nextUrl.searchParams.get("lat"));
  const lng = Number(req.nextUrl.searchParams.get("lng"));
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return fail("Coordenadas inválidas", 400);
  }

  const name = req.nextUrl.searchParams.get("name")?.trim().slice(0, 120) || undefined;
  const key = `${lat.toFixed(4)},${lng.toFixed(4)},${name?.toLowerCase() ?? ""}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return ok({ candidates: hit.candidates, source: "OpenStreetMap" });

  const rl = await consumeRateLimit(`outline:${auth.principal.userId}`, 30, 10 * 60_000);
  if (!rl.allowed) return tooManyRequests(rl.retryAfterSec, "Buscaste muchos contornos seguidos. Espera un momento.");

  try {
    const candidates = await fetchMarketOutlines({ lat, lng }, { name });
    cache.set(key, { at: Date.now(), candidates });
    if (cache.size > 200) cache.delete(cache.keys().next().value!);
    return ok({ candidates, source: "OpenStreetMap" });
  } catch {
    return fail("El servicio de mapas no respondió. Puedes dibujar el contorno a mano.", 502);
  }
}
