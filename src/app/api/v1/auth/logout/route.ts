import { NextRequest } from "next/server";
import { z } from "zod";
import { ok, fail, parseBody } from "@/lib/api";
import { revokeMobileRefreshToken } from "@/lib/jwt";

const schema = z.object({
  refreshToken: z.string().min(1),
});

/** POST /api/v1/auth/logout — Revoca refresh token (logout) */
export async function POST(req: NextRequest) {
  const { data, error } = await parseBody(req, schema);
  if (error) return error;

  const revoked = await revokeMobileRefreshToken(data.refreshToken);
  if (!revoked) {
    return fail("Refresh token no encontrado o ya revocado", 404);
  }

  return ok({ ok: true });
}