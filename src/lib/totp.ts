/**
 * Códigos de una app autenticadora (TOTP, RFC 6238: SHA-1, 6 números, 30 segundos).
 * Es lo que entienden Google Authenticator, Microsoft Authenticator, Authy, 1Password, etc.
 * Se calcula aquí mismo: no interviene ningún servicio externo.
 */
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const STEP_S = 30;
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32(buf: Uint8Array): string {
  let bits = 0, value = 0, out = "";
  for (const b of buf) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
    value &= (1 << bits) - 1;
  }
  return bits ? out + B32[(value << (5 - bits)) & 31] : out;
}

function fromBase32(s: string): Buffer {
  let bits = 0, value = 0;
  const out: number[] = [];
  for (const c of s) {
    value = (value << 5) | B32.indexOf(c);
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
    value &= (1 << bits) - 1;
  }
  return Buffer.from(out);
}

export const newSecret = (): string => base32(randomBytes(20));

export function totpAt(secret: string, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const h = createHmac("sha1", fromBase32(secret)).update(counter).digest();
  const n = h.readUInt32BE(h[h.length - 1] & 15) & 0x7fffffff;
  return String(n % 1_000_000).padStart(6, "0");
}

/**
 * Devuelve el periodo del código si es correcto (acepta el anterior y el siguiente por relojes
 * desfasados); null si no. Quien llama guarda ese periodo para que el código no sirva dos veces.
 */
export function matchTotp(secret: string, code: string, now: number = Date.now()): number | null {
  if (!/^\d{6}$/.test(code)) return null;
  const current = Math.floor(now / 1000 / STEP_S);
  for (const step of [current, current - 1, current + 1]) {
    if (timingSafeEqual(Buffer.from(totpAt(secret, step)), Buffer.from(code))) return step;
  }
  return null;
}

/** Lo que va dentro del QR. */
export const otpauthUri = (secret: string, account: string): string =>
  `otpauth://totp/${encodeURIComponent(`Puestito:${account}`)}?secret=${secret}&issuer=Puestito`;

/** Códigos de respaldo de un solo uso, por si se pierde el celular: "ABCDE-FGH23". */
export const newBackupCodes = (count = 8): string[] =>
  Array.from({ length: count }, () => {
    const c = base32(randomBytes(7)).slice(0, 10);
    return `${c.slice(0, 5)}-${c.slice(5)}`;
  });

export const normalizeBackupCode = (raw: string): string => raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
