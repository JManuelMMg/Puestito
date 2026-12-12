import { NextRequest } from "next/server";
import crypto from "crypto";
import { ok, fail } from "@/lib/api";
import { reconcilePending } from "@/modules/payments/pey/reconcile";
import { purgeRateLimits } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * GET /api/v1/cron/reconcile-pey — barrido de respaldo con PEY (cobros pendientes y CLABEs en validación).
 * Lo llama Vercel Cron con `Authorization: Bearer <CRON_SECRET>`. Sin CRON_SECRET configurado no corre.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return fail("CRON_SECRET no configurado", 503);
  const given = req.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  const same = given.length === expected.length && crypto.timingSafeEqual(Buffer.from(given), Buffer.from(expected));
  if (!same) return fail("No autorizado", 401);
  // Limpieza de contadores de límite de peticiones de más de un día.
  const rateLimitsPurged = await purgeRateLimits().catch(() => 0);
  if (!process.env.PEY_API_KEY) return ok({ skipped: "PEY_API_KEY no configurada", rateLimitsPurged });

  const result = await reconcilePending();
  return ok({ ...result, rateLimitsPurged });
}
