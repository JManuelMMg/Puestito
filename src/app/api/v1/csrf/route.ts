import { ok, fail, requirePrincipalFromRequest } from "@/lib/api";
import { generateCsrfToken } from "@/lib/security";

/**
 * GET /api/v1/csrf — emite el token CSRF de la sesión actual.
 * El cliente lo usa en el header x-csrf-token para requests de escritura.
 */
export async function GET(req: Request) {
  const auth = await requirePrincipalFromRequest(req);
  if ("response" in auth) return auth.response;

  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret) return fail("CSRF no configurado", 500);

  return ok({ token: generateCsrfToken(auth.principal.userId, secret) });
}
