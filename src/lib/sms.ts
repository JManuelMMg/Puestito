/**
 * Códigos por SMS. En producción los genera, envía y revisa Twilio Verify (el código nunca pasa
 * por nuestra base). En desarrollo, con SMS_DEV_MODE=1, el código sale en la consola del servidor.
 */
import { randomInt } from "node:crypto";

export type SmsMode = "twilio" | "dev" | "misconfigured" | "off";

const VARS = ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_VERIFY_SERVICE_SID"] as const;

/**
 * - off: no hay ninguna variable de Twilio → no se pide código (nadie se queda fuera).
 * - misconfigured: falta alguna → sí se exige, pero no se puede enviar: mejor un error claro
 *   que dejar entrar sin código cuando alguien ya quiso activarlo.
 */
export function smsMode(env: Record<string, string | undefined> = process.env): SmsMode {
  const set = VARS.filter((v) => env[v]?.trim()).length;
  if (set === VARS.length) return "twilio";
  if (set > 0) return "misconfigured";
  if (env.SMS_DEV_MODE === "1" && env.NODE_ENV !== "production") return "dev";
  return "off";
}

/** "•• •••• 1234": lo suficiente para reconocerlo sin revelarlo. */
export const maskPhone = (phone: string) => `•• •••• ${phone.slice(-4)}`;

// En globalThis: cada ruta de Next puede tener su propia copia de este módulo.
const devCodes = ((globalThis as { __smsDevCodes?: Map<string, string> }).__smsDevCodes ??= new Map());

async function twilio(path: string, body: Record<string, string>): Promise<{ status: number; json: { status?: string; code?: number } }> {
  const env = process.env;
  const res = await fetch(`https://verify.twilio.com/v2/Services/${env.TWILIO_VERIFY_SERVICE_SID?.trim()}/${path}`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${env.TWILIO_ACCOUNT_SID?.trim()}:${env.TWILIO_AUTH_TOKEN?.trim()}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams(body),
    signal: AbortSignal.timeout(10_000),
  });
  return { status: res.status, json: await res.json().catch(() => ({})) };
}

/** Envía un código. false = no salió (sin detalles sensibles en el log). */
export async function sendSmsCode(phone: string): Promise<boolean> {
  const mode = smsMode();
  if (mode === "dev") {
    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    devCodes.set(phone, code);
    console.log(`[sms:dev] código para ${maskPhone(phone)}: ${code}`);
    return true;
  }
  if (mode !== "twilio") {
    console.error("[sms] faltan variables de Twilio:", VARS.filter((v) => !process.env[v]?.trim()).join(", "));
    return false;
  }
  try {
    const r = await twilio("Verifications", { To: phone, Channel: "sms", Locale: "es" });
    if (r.status >= 200 && r.status < 300) return true;
    console.error("[sms] Twilio no envió el código", r.status, r.json.code ?? "");
  } catch (e) {
    console.error("[sms] Twilio no respondió", e instanceof Error ? e.name : "error");
  }
  return false;
}

/** "error" = el proveedor falló: no es culpa de la persona ni prueba nada, así que no deja pasar. */
export async function checkSmsCode(phone: string, code: string): Promise<"approved" | "wrong" | "expired" | "error"> {
  if (!/^\d{4,10}$/.test(code)) return "wrong";
  const mode = smsMode();
  if (mode === "dev") {
    const real = devCodes.get(phone);
    if (!real) return "expired";
    if (real !== code) return "wrong";
    devCodes.delete(phone);
    return "approved";
  }
  if (mode !== "twilio") return "error";
  try {
    const r = await twilio("VerificationCheck", { To: phone, Code: code });
    if (r.status === 404 || r.status === 429) return "expired"; // ya usado, vencido o demasiados intentos
    if (r.status < 200 || r.status >= 300) {
      console.error("[sms] Twilio no revisó el código", r.status, r.json.code ?? "");
      return "error";
    }
    return r.json.status === "approved" ? "approved" : "wrong";
  } catch (e) {
    console.error("[sms] Twilio no respondió", e instanceof Error ? e.name : "error");
    return "error";
  }
}
