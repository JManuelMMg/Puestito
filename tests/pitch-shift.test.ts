import { test } from "node:test";
import assert from "node:assert/strict";
import { shiftVoice, decodePcm16Wav, encodePcm16Wav } from "../src/modules/voice/pitch-shift.ts";

const SR = 44100;

/** Tono "vocal" de prueba: fundamental + armónicos. */
function voiced(f0: number, seconds: number): Float32Array {
  const s = new Float32Array(Math.round(SR * seconds));
  for (let i = 0; i < s.length; i++) {
    let x = 0;
    for (let h = 1; h <= 6; h++) x += Math.sin((2 * Math.PI * f0 * h * i) / SR) / h;
    s[i] = 0.3 * x;
  }
  return s;
}

/** Frecuencia fundamental por autocorrelación en el centro de la señal. */
function f0(s: Float32Array): number {
  const start = Math.floor(s.length / 2), win = 2048;
  let best = 0, lag = 0;
  for (let l = Math.floor(SR / 500); l <= Math.ceil(SR / 80); l++) {
    let c = 0;
    for (let k = 0; k < win; k++) c += s[start + k] * s[start + k + l];
    if (c > best) { best = c; lag = l; }
  }
  return SR / lag;
}

test("sube el tono 1.3× sin cambiar la duración", () => {
  const input = voiced(150, 1);
  const out = shiftVoice(input, SR, 1.3);
  assert.equal(out.length, input.length);
  assert.ok(Math.abs(f0(out) - 195) < 8, `f0 ${f0(out).toFixed(1)} Hz`);
});

test("factor 1 o audio muy corto se devuelven sin tocar", () => {
  const input = voiced(150, 1);
  assert.equal(shiftVoice(input, SR, 1), input);
  const tiny = voiced(150, 0.01);
  assert.equal(shiftVoice(tiny, SR, 1.3), tiny);
});

test("WAV de 16 bits ida y vuelta", () => {
  const input = voiced(200, 0.2);
  const wav = decodePcm16Wav(encodePcm16Wav(input, SR));
  assert.ok(wav);
  assert.equal(wav.sampleRate, SR);
  assert.equal(wav.samples.length, input.length);
  assert.ok(Math.abs(wav.samples[100] - input[100]) < 1e-3);
  assert.equal(decodePcm16Wav(new ArrayBuffer(10)), null);
});
