/**
 * Límite de intentos y de peticiones (anti fuerza bruta, anti abuso).
 *
 * Los contadores viven en la base (tabla RateLimit) para que el límite valga en TODAS las
 * instancias del servidor: en Vercel cada petición puede caer en una instancia distinta y
 * un contador en memoria se reinicia solo. Si la base falla, se usa memoria como respaldo
 * para no tumbar el login por eso.
 */
import { prisma } from "@/lib/prisma";

const MAX_ATTEMPTS = 5;
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000; // 15 minutos

type Hit = { count: number; windowStart: number };
const memory = new Map<string, Hit>();
let warned = false;

function warnOnce(e: unknown) {
  if (warned) return;
  warned = true;
  console.error("[rate-limit] la base no respondió; usando memoria como respaldo", e instanceof Error ? e.message : e);
}

function memoryHit(key: string, windowMs: number, increment: boolean): Hit {
  const now = Date.now();
  let rec = memory.get(key);
  if (!rec || now - rec.windowStart > windowMs) rec = { count: 0, windowStart: now };
  if (increment) rec.count++;
  memory.set(key, rec);
  if (memory.size > 10_000) memory.delete(memory.keys().next().value as string);
  return rec;
}

/** Suma 1 al contador de `key` dentro de la ventana y devuelve el total actual. */
async function increment(key: string, windowMs: number): Promise<Hit> {
  const now = new Date();
  try {
    let row = await prisma.rateLimit.upsert({
      where: { key },
      create: { key, count: 1, windowStart: now },
      update: { count: { increment: 1 } },
    });
    if (now.getTime() - row.windowStart.getTime() > windowMs) {
      // La ventana anterior ya venció: este intento abre una nueva.
      row = await prisma.rateLimit.update({ where: { key }, data: { count: 1, windowStart: now } });
    }
    return { count: row.count, windowStart: row.windowStart.getTime() };
  } catch (e) {
    warnOnce(e);
    return memoryHit(key, windowMs, true);
  }
}

async function read(key: string, windowMs: number): Promise<Hit | null> {
  try {
    const row = await prisma.rateLimit.findUnique({ where: { key } });
    if (!row || Date.now() - row.windowStart.getTime() > windowMs) return null;
    return { count: row.count, windowStart: row.windowStart.getTime() };
  } catch (e) {
    warnOnce(e);
    const rec = memoryHit(key, windowMs, false);
    return rec.count ? rec : null;
  }
}

/**
 * Límite de peticiones: cuenta ESTA petición y dice si todavía cabe.
 * Ej.: `await consumeRateLimit(\`chat:${ip}\`, 25, 60_000)` → 25 por minuto.
 */
export async function consumeRateLimit(
  key: string,
  limit: number,
  windowMs: number,
): Promise<{ allowed: boolean; retryAfterSec: number }> {
  const hit = await increment(`rl:${key}`, windowMs);
  const retryAfterSec = Math.max(1, Math.ceil((hit.windowStart + windowMs - Date.now()) / 1000));
  return { allowed: hit.count <= limit, retryAfterSec };
}

/** ¿Este identificador (correo, ip, usuario) está bloqueado por demasiados fallos? */
export async function checkLoginAttempts(
  identifier: string,
  max = MAX_ATTEMPTS,
): Promise<{ allowed: boolean; remainingAttempts: number; blockedUntil?: number }> {
  const hit = await read(`fail:${identifier}`, ATTEMPT_WINDOW_MS);
  if (!hit || hit.count < max) return { allowed: true, remainingAttempts: max - (hit?.count ?? 0) };
  return { allowed: false, remainingAttempts: 0, blockedUntil: hit.windowStart + ATTEMPT_WINDOW_MS };
}

/** Registra un intento fallido (o una acción contada) para `identifier`. */
export async function recordFailedAttempt(identifier: string): Promise<void> {
  await increment(`fail:${identifier}`, ATTEMPT_WINDOW_MS);
}

/** Tras un acceso correcto se olvidan los fallos de ese identificador. */
export async function recordSuccessfulAttempt(identifier: string): Promise<void> {
  memory.delete(`fail:${identifier}`);
  await prisma.rateLimit.deleteMany({ where: { key: `fail:${identifier}` } }).catch(warnOnce);
}

export function getBlockTimeRemaining(blockedUntil: number): number {
  return Math.max(0, blockedUntil - Date.now());
}

/** Borra contadores viejos (lo llama el cron diario). */
export async function purgeRateLimits(olderThanMs = 24 * 3600_000): Promise<number> {
  const r = await prisma.rateLimit.deleteMany({ where: { updatedAt: { lt: new Date(Date.now() - olderThanMs) } } });
  return r.count;
}

/**
 * IP del cliente. En Vercel `x-real-ip` y el primer valor de `x-forwarded-for` los pone
 * la propia plataforma (no se pueden falsificar desde fuera).
 */
export function clientIp(req: Request): string {
  return (
    req.headers.get("x-real-ip")?.trim() ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

/** Respuesta 429 estándar con Retry-After. */
export function tooManyRequests(retryAfterSec: number, message = "Demasiadas solicitudes. Espera un momento e intenta de nuevo.") {
  return new Response(JSON.stringify({ ok: false, error: message }), {
    status: 429,
    headers: { "content-type": "application/json", "retry-after": String(retryAfterSec) },
  });
}
