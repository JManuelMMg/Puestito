import { createHmac } from "crypto";
import { fail } from "@/lib/api";

/**
 * Genera un token CSRF simple basado en la sesión del usuario.
 * Para producción, usar un token más robusto con firma.
 */
export function generateCsrfToken(userId: string, secret: string): string {
  const hmac = createHmac("sha256", secret);
  hmac.update(userId);
  return hmac.digest("hex");
}

/**
 * Verifica el token CSRF en requests que usan cookies de sesión.
 * Retorna null si es válido, o un error response si no.
 */
export function verifyCsrf(req: Request, userId: string): Response | null {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret) return null; // En desarrollo sin secret, permitir

  const csrfToken = req.headers.get("x-csrf-token");
  const expectedToken = generateCsrfToken(userId, secret);

  if (!csrfToken || csrfToken !== expectedToken) {
    return fail("Token CSRF inválido", 403);
  }

  return null;
}

/**
 * Headers de seguridad para APIs.
 */
export function securityHeaders(): Record<string, string> {
  return {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "X-XSS-Protection": "1; mode=block",
    "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
    "Referrer-Policy": "strict-origin-when-cross-origin",
  };
}
