import crypto from "crypto";

const ALGO = "aes-256-gcm";

function key(): Buffer {
  const secret = process.env.NEXTAUTH_SECRET ?? "puestito-dev-secret";
  return crypto.createHash("sha256").update(secret).digest();
}

/** Cifra datos sensibles (p.ej. CLABE completa) antes de persistirlos. */
export function encrypt(plaintext: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGO, key(), iv);
  const enc = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64")}.${tag.toString("base64")}.${enc.toString("base64")}`;
}

export function decrypt(payload: string): string {
  const [ivB, tagB, dataB] = payload.split(".");
  const decipher = crypto.createDecipheriv(
    ALGO,
    key(),
    Buffer.from(ivB, "base64"),
  );
  decipher.setAuthTag(Buffer.from(tagB, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(dataB, "base64")),
    decipher.final(),
  ]).toString("utf8");
}

export function sha256(input: string): string {
  return crypto.createHash("sha256").update(input).digest("hex");
}

/** Valida formato CLABE (18 dígitos + dígito verificador módulo 10). */
export function isValidClabe(clabe: string): boolean {
  if (!/^\d{18}$/.test(clabe)) return false;
  const digits = clabe.split("").map(Number);
  const check = digits.pop()!;
  const sum = digits.reduce((acc, d, i) => {
    const v = d * ([3, 7, 1][i % 3]);
    return acc + (v % 10) + Math.floor(v / 10);
  }, 0);
  return (10 - (sum % 10)) % 10 === check;
}
