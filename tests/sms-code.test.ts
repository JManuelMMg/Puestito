import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { normalizeMxPhone } from "../src/lib/phone.ts";
import { checkSmsCode, maskPhone, sendSmsCode, smsMode } from "../src/lib/sms.ts";
import { decodeFactor, encodeFactor } from "../src/lib/factor-message.ts";

const T = { TWILIO_ACCOUNT_SID: "AC1", TWILIO_AUTH_TOKEN: "t", TWILIO_VERIFY_SERVICE_SID: "VA1" };
const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
  for (const k of [...Object.keys(T), "SMS_DEV_MODE"]) delete process.env[k];
});
const reply = (status: number, body: unknown) => {
  const calls: { url: string; body: string }[] = [];
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    calls.push({ url, body: String(init.body) });
    return new Response(JSON.stringify(body), { status });
  }) as typeof fetch;
  return calls;
};

test("celular: acepta las formas comunes de México y rechaza lo demás", () => {
  for (const v of ["5512345678", "55 1234 5678", "+52 55 1234 5678", "+5215512345678", "525512345678"]) assert.equal(normalizeMxPhone(v), "+525512345678", v);
  for (const v of ["", null, "12345", "+1 415 555 0100", "0000000000", "55123456789012"]) assert.equal(normalizeMxPhone(v), null, String(v));
  assert.equal(maskPhone("+525512345678"), "•• •••• 5678");
});

test("modo: apagado sin variables, a medias exige y producción nunca usa el modo de prueba", () => {
  assert.equal(smsMode({}), "off");
  assert.equal(smsMode(T), "twilio");
  assert.equal(smsMode({ TWILIO_ACCOUNT_SID: "AC1" }), "misconfigured");
  assert.equal(smsMode({ SMS_DEV_MODE: "1", NODE_ENV: "development" }), "dev");
  assert.equal(smsMode({ SMS_DEV_MODE: "1", NODE_ENV: "production" }), "off");
});

test("Twilio: envía por SMS y solo 'approved' deja pasar", async () => {
  Object.assign(process.env, T);
  const calls = reply(201, { status: "pending" });
  assert.equal(await sendSmsCode("+525512345678"), true);
  assert.equal(calls[0].url, "https://verify.twilio.com/v2/Services/VA1/Verifications");
  assert.match(calls[0].body, /To=%2B525512345678&Channel=sms/);

  reply(200, { status: "approved" });
  assert.equal(await checkSmsCode("+525512345678", "123456"), "approved");
  reply(200, { status: "pending" });
  assert.equal(await checkSmsCode("+525512345678", "123456"), "wrong");
  reply(404, {});
  assert.equal(await checkSmsCode("+525512345678", "123456"), "expired");
});

test("Twilio caído, con credenciales malas o a medias: nunca deja pasar", async () => {
  const err = console.error;
  console.error = () => {};
  try {
    Object.assign(process.env, T);
    reply(401, { code: 20003 });
    assert.equal(await sendSmsCode("+525512345678"), false);
    assert.equal(await checkSmsCode("+525512345678", "123456"), "error");
    globalThis.fetch = (async () => { throw new Error("red"); }) as typeof fetch;
    assert.equal(await sendSmsCode("+525512345678"), false);
    assert.equal(await checkSmsCode("+525512345678", "123456"), "error");
    delete process.env.TWILIO_AUTH_TOKEN;
    assert.equal(await sendSmsCode("+525512345678"), false);
    assert.equal(await checkSmsCode("+525512345678", "123456"), "error");
  } finally {
    console.error = err;
  }
});

test("el aviso del segundo paso viaja completo y no se confunde con otros errores", () => {
  const f = { status: "sent", challengeId: "abc", hint: "•• •••• 5678" } as const;
  assert.deepEqual(decodeFactor(encodeFactor(f)), f);
  assert.equal(decodeFactor("Credenciales inválidas."), null);
  assert.equal(decodeFactor("SMS:{roto"), null);
  assert.equal(decodeFactor(undefined), null);
});
