import { prisma } from "@/lib/prisma";

/**
 * Idempotencia durable: la clave se inserta antes de procesar.
 * Devuelve true si la operación ya fue procesada (y su respuesta guardada).
 */
export async function beginIdempotent(
  key: string,
  scope: string,
  ttlMinutes = 60 * 24,
): Promise<{ duplicate: boolean; response?: unknown }> {
  const expiresAt = new Date(Date.now() + ttlMinutes * 60_000);
  try {
    await prisma.idempotencyKey.create({
      data: { key, scope, expiresAt },
    });
    return { duplicate: false };
  } catch {
    const existing = await prisma.idempotencyKey.findUnique({ where: { key } });
    if (existing?.status === "DONE" && existing.response) {
      return { duplicate: true, response: existing.response };
    }
    return { duplicate: false };
  }
}

export async function completeIdempotent(key: string, response: unknown) {
  await prisma.idempotencyKey.update({
    where: { key },
    data: { status: "DONE", response: response as object },
  });
}
