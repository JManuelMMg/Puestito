import { NextRequest, NextResponse } from "next/server";
import { handleTelegramUpdate } from "@/modules/telegram/bot";

export const dynamic = "force-dynamic";

/**
 * POST /api/webhooks/telegram
 * Telegram envía las actualizaciones del bot aquí.
 * Se verifica el header secret-token configurado al registrar el webhook.
 */
export async function POST(req: NextRequest) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (secret) {
    const header = req.headers.get("x-telegram-bot-api-secret-token");
    if (header !== secret) {
      return NextResponse.json({ ok: false }, { status: 401 });
    }
  }

  const update = await req.json().catch(() => null);
  if (!update) return NextResponse.json({ ok: false }, { status: 400 });

  // Responder rápido; el procesamiento es ligero (consultas indexed).
  await handleTelegramUpdate(update).catch(() => {});
  return NextResponse.json({ ok: true });
}
