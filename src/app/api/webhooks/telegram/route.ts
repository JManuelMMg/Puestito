import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { handleTelegramUpdate } from "@/modules/telegram/bot";

export const dynamic = "force-dynamic";

/**
 * POST /api/webhooks/telegram
 * Telegram envía las actualizaciones del bot aquí.
 * Se verifica el header secret-token configurado al registrar el webhook (npm run telegram:setup).
 * Sin TELEGRAM_WEBHOOK_SECRET no se atiende nada: cualquiera podría hacerse pasar por Telegram.
 */
export async function POST(req: NextRequest) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!secret) return NextResponse.json({ ok: false }, { status: 503 });
  const given = Buffer.from(req.headers.get("x-telegram-bot-api-secret-token") ?? "");
  const expected = Buffer.from(secret);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  const update = await req.json().catch(() => null);
  if (!update) return NextResponse.json({ ok: false }, { status: 400 });

  // Responder rápido; el procesamiento es ligero (consultas indexed).
  await handleTelegramUpdate(update).catch((e) => console.error("[telegram] error al atender", e instanceof Error ? e.message : e));
  return NextResponse.json({ ok: true });
}
