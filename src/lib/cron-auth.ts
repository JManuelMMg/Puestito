import crypto from "crypto";
import { fail } from "@/lib/api";

/** Solo Vercel Cron (`Authorization: Bearer <CRON_SECRET>`). Sin CRON_SECRET configurado no corre nada. */
export function cronAuthError(req: Request): Response | null {
  const secret = process.env.CRON_SECRET;
  if (!secret) return fail("CRON_SECRET no configurado", 503);
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && crypto.timingSafeEqual(given, expected) ? null : fail("No autorizado", 401);
}
