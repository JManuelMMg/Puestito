import { test } from "node:test";
import assert from "node:assert/strict";
import { base32, matchTotp, newBackupCodes, newSecret, normalizeBackupCode, otpauthUri, totpAt } from "../src/lib/totp.ts";
import { decodeFactor, encodeFactor } from "../src/lib/factor-message.ts";
import { normalizeMxPhone } from "../src/lib/phone.ts";

const RFC = base32(Buffer.from("12345678901234567890"));

test("los códigos son los del estándar (vectores de RFC 6238)", () => {
  assert.equal(RFC, "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
  for (const [sec, code] of [[59, "287082"], [1111111109, "081804"], [1111111111, "050471"], [1234567890, "005924"], [2000000000, "279037"], [20000000000, "353130"]] as const) {
    assert.equal(totpAt(RFC, Math.floor(sec / 30)), code);
  }
});

test("acepta un periodo de desfase del reloj y nada más", () => {
  const now = 1_800_000_000_000;
  const step = now / 30_000;
  for (const d of [-1, 0, 1]) assert.equal(matchTotp(RFC, totpAt(RFC, step + d), now), step + d);
  for (const d of [-3, 3]) assert.equal(matchTotp(RFC, totpAt(RFC, step + d), now), null);
  for (const bad of ["", "12345", "1234567", "abcdef"]) assert.equal(matchTotp(RFC, bad, now), null);
});

test("claves y códigos de respaldo: formato correcto y sin repetirse", () => {
  assert.match(newSecret(), /^[A-Z2-7]{32}$/);
  const codes = newBackupCodes();
  assert.equal(new Set(codes).size, 8);
  for (const c of codes) assert.match(c, /^[A-Z2-7]{5}-[A-Z2-7]{5}$/);
  assert.equal(normalizeBackupCode(" abcde fgh23 "), normalizeBackupCode("ABCDE-FGH23"));
  const u = new URL(otpauthUri("ABC", "ana+1@x.mx"));
  assert.equal(decodeURIComponent(u.pathname), "/Puestito:ana+1@x.mx");
  assert.equal(u.searchParams.get("secret"), "ABC");
});

test("el aviso del segundo paso viaja completo y no se confunde con otros errores", () => {
  const f = { status: "error", message: "El código no coincide." } as const;
  assert.deepEqual(decodeFactor(encodeFactor(f)), f);
  assert.equal(decodeFactor("Credenciales inválidas."), null);
  assert.equal(decodeFactor("2FA:{roto"), null);
  assert.equal(decodeFactor(undefined), null);
});

test("celular: acepta las formas comunes de México y rechaza lo demás", () => {
  for (const v of ["5512345678", "55 1234 5678", "+52 55 1234 5678", "+5215512345678", "525512345678"]) assert.equal(normalizeMxPhone(v), "+525512345678", v);
  for (const v of ["", null, "12345", "+1 415 555 0100", "0000000000", "55123456789012"]) assert.equal(normalizeMxPhone(v), null, String(v));
});
