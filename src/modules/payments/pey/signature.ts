import crypto from "crypto";

/**
 * Validación de webhooks PEY con Standard Webhooks.
 * Header: `webhook-signature: v1,<base64-signature>`
 * El secreto (whsec_...) se decodifica de base64; la firma es HMAC-SHA256
 * sobre `${webhook-id}.${webhook-timestamp}.${body}`.
 */

function decodeSecret(secret: string): Buffer {
  const raw = secret.startsWith("whsec_") ? secret.slice(6) : secret;
  // Standard Webhooks secrets are base64; fall back to utf8 bytes.
  try {
    const b = Buffer.from(raw, "base64");
    if (b.length >= 16) return b;
  } catch {
    /* ignore */
  }
  return Buffer.from(raw, "utf8");
}

export function verifyPeySignature(input: {
  body: string; // cuerpo CRUDO de la petición
  headers: Headers;
  secret?: string;
  toleranceSeconds?: number;
}): { ok: boolean; reason?: string } {
  const secret = input.secret ?? process.env.PEY_WEBHOOK_SECRET;
  if (!secret) return { ok: false, reason: "PEY_WEBHOOK_SECRET no configurado" };

  const msgId = input.headers.get("webhook-id");
  const timestamp = input.headers.get("webhook-timestamp");
  const signatureHeader = input.headers.get("webhook-signature");

  if (!msgId || !timestamp || !signatureHeader) {
    return { ok: false, reason: "Faltan headers webhook-id/timestamp/signature" };
  }

  const ts = Number(timestamp);
  const tolerance = input.toleranceSeconds ?? 300;
  if (!Number.isFinite(ts) || Math.abs(Date.now() / 1000 - ts) > tolerance) {
    return { ok: false, reason: "Timestamp fuera de tolerancia" };
  }

  const signedContent = `${msgId}.${timestamp}.${input.body}`;
  const expected = crypto
    .createHmac("sha256", decodeSecret(secret))
    .update(signedContent, "utf8")
    .digest("base64");

  const signatures = signatureHeader
    .split(" ")
    .map((s) => s.replace(/^v1,/, ""))
    .filter(Boolean);

  const ok = signatures.some((sig) => {
    try {
      return crypto.timingSafeEqual(
        Buffer.from(sig, "base64"),
        Buffer.from(expected, "base64"),
      );
    } catch {
      return false;
    }
  });

  return ok ? { ok: true } : { ok: false, reason: "Firma inválida" };
}
