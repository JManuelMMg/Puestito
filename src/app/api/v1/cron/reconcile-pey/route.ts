import { NextRequest } from "next/server";
import { ok } from "@/lib/api";
import { cronAuthError } from "@/lib/cron-auth";
import { reconcilePending } from "@/modules/payments/pey/reconcile";
import { purgeRateLimits } from "@/lib/rate-limit";
import { purgeChallenges } from "@/lib/second-factor";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * GET /api/v1/cron/reconcile-pey — barrido de respaldo con PEY (cobros pendientes y CLABEs en validación).
 * Lo llama Vercel Cron con `Authorization: Bearer <CRON_SECRET>`. Sin CRON_SECRET configurado no corre.
 */
export async function GET(req: NextRequest) {
  const denied = cronAuthError(req);
  if (denied) return denied;
  // Limpieza de contadores de límite de peticiones de más de un día.
  const rateLimitsPurged = await purgeRateLimits().catch(() => 0);
  await purgeChallenges().catch(() => 0);
  if (!process.env.PEY_API_KEY) return ok({ skipped: "PEY_API_KEY no configurada", rateLimitsPurged });

  const result = await reconcilePending();
  return ok({ ...result, rateLimitsPurged });
}
