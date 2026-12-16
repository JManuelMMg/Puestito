import { NextRequest } from "next/server";
import { ok, fail } from "@/lib/api";
import { cronAuthError } from "@/lib/cron-auth";
import { telegramConfigured } from "@/modules/telegram/client";
import { sendDailyReports } from "@/modules/telegram/bot";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** GET /api/v1/cron/telegram-report — manda el corte del día por Telegram. Corre a las 9 p.m. de México (03:00 UTC). */
export async function GET(req: NextRequest) {
  const denied = cronAuthError(req);
  if (denied) return denied;
  if (!telegramConfigured()) return fail("TELEGRAM_BOT_TOKEN no configurado", 503);
  return ok(await sendDailyReports());
}
