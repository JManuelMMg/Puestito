import { createHmac, timingSafeEqual } from "crypto";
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
  if (!secret) {
    // Solo en desarrollo local se permite sin secreto; en producción se rechaza siempre.
    return process.env.NODE_ENV === "production" ? fail("Servidor sin configurar", 503) : null;
  }

  const csrfToken = req.headers.get("x-csrf-token") ?? "";
  const expectedToken = generateCsrfToken(userId, secret);
  const a = Buffer.from(csrfToken);
  const b = Buffer.from(expectedToken);
  // Comparación en tiempo constante: no deja adivinar el token carácter por carácter.
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return fail("Token CSRF inválido", 403);
  }

  return null;
}

/**
 * Solo permite llamadas hechas desde la propia app (navegador en el mismo
 * origen). Bloquea el uso externo de endpoints públicos costosos (chat, voz)
 * desde otros sitios, scripts o integraciones.
 */
export function requireSameOrigin(req: Request): Response | null {
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") {
    return fail("Este servicio solo está disponible dentro de Puestito", 403);
  }
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (origin) {
    try {
      if (new URL(origin).host !== host) {
        return fail("Este servicio solo está disponible dentro de Puestito", 403);
      }
    } catch {
      return fail("Origen inválido", 403);
    }
  } else if (!site && req.headers.get("x-puestito-client") !== "mobile") {
    // Sin Origin ni Sec-Fetch-Site y sin ser la app móvil de Puestito:
    // no es la app (curl, scripts). Un sitio web externo no puede llegar
    // aquí: el navegador siempre envía Origin en peticiones entre sitios.
    return fail("Este servicio solo está disponible dentro de Puestito", 403);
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
