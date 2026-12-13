/**
 * Cambio de tono para la voz de Canelito, sin cambiar la velocidad.
 *
 * 1. Remuestrea por `factor`: sube tono y formantes juntos (la "talla" de la voz),
 *    que es lo que hace que suene más joven y no solo más aguda.
 * 2. Estira de vuelta a la duración original con WSOLA (solapa ventanas buscando
 *    el punto más parecido), para que no hable más rápido.
 *
 * Funciona sobre muestras crudas (Float32Array) para poder probarlo en Node.
 */

/** Factor por defecto: ~+4.5 semitonos (Ray: ~185 Hz → ~240 Hz, rango de voz infantil/adolescente). */
export const YOUTH_PITCH_FACTOR = 1.3;

function resample(input: Float32Array, factor: number): Float32Array {
  const outLen = Math.max(1, Math.floor(input.length / factor));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const pos = i * factor;
    const i0 = Math.floor(pos);
    const frac = pos - i0;
    const a = input[i0] ?? 0;
    const b = input[i0 + 1] ?? a;
    out[i] = a + (b - a) * frac;
  }
  return out;
}

/** Estira `input` hasta `targetLen` muestras sin cambiar el tono (WSOLA). */
function timeStretch(input: Float32Array, targetLen: number, sampleRate: number): Float32Array {
  const frame = Math.round(sampleRate * 0.03); // 30 ms
  const hop = Math.floor(frame / 2);
  const tolerance = Math.round(sampleRate * 0.008); // busca ±8 ms
  const window = new Float32Array(frame);
  for (let i = 0; i < frame; i++) window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (frame - 1));

  const out = new Float32Array(targetLen + frame);
  const norm = new Float32Array(targetLen + frame);
  const ratio = input.length / Math.max(1, targetLen); // < 1: hay que alargar
  let prevStart = 0;

  for (let outPos = 0; outPos < targetLen; outPos += hop) {
    const nominal = Math.round(outPos * ratio);
    let best = nominal;
    if (outPos > 0) {
      // Lo que "debería" seguir a la ventana anterior, para empatar la forma de onda.
      const natural = prevStart + hop;
      let bestScore = -Infinity;
      const from = Math.max(0, nominal - tolerance);
      const to = Math.min(input.length - frame, nominal + tolerance);
      for (let cand = from; cand <= to; cand += 2) {
        let score = 0;
        for (let k = 0; k < hop; k += 4) score += (input[cand + k] ?? 0) * (input[natural + k] ?? 0);
        if (score > bestScore) {
          bestScore = score;
          best = cand;
        }
      }
    }
    best = Math.max(0, Math.min(best, Math.max(0, input.length - frame)));
    for (let k = 0; k < frame; k++) {
      const w = window[k];
      out[outPos + k] += (input[best + k] ?? 0) * w;
      norm[outPos + k] += w;
    }
    prevStart = best;
  }
  const result = new Float32Array(targetLen);
  for (let i = 0; i < targetLen; i++) result[i] = norm[i] > 1e-3 ? out[i] / norm[i] : 0;
  return result;
}

/** Sube el tono `factor` veces (1 = sin cambio) conservando la duración. */
export function shiftVoice(samples: Float32Array, sampleRate: number, factor = YOUTH_PITCH_FACTOR): Float32Array {
  if (!(factor > 1.001) || samples.length < sampleRate * 0.05) return samples;
  return timeStretch(resample(samples, factor), samples.length, sampleRate);
}

/** Lee un WAV PCM de 16 bits (lo que entrega /api/v1/tts). Devuelve null si no es ese formato. */
export function decodePcm16Wav(buf: ArrayBuffer): { sampleRate: number; samples: Float32Array } | null {
  const v = new DataView(buf);
  if (buf.byteLength < 44 || v.getUint32(0, false) !== 0x52494646 || v.getUint32(8, false) !== 0x57415645) return null;
  let off = 12;
  let sampleRate = 0;
  let channels = 1;
  let bits = 0;
  let format = 0;
  while (off + 8 <= buf.byteLength) {
    const id = v.getUint32(off, false);
    const size = v.getUint32(off + 4, true);
    if (id === 0x666d7420) {
      format = v.getUint16(off + 8, true);
      channels = v.getUint16(off + 10, true);
      sampleRate = v.getUint32(off + 12, true);
      bits = v.getUint16(off + 22, true);
    } else if (id === 0x64617461) {
      if (format !== 1 || bits !== 16 || !sampleRate || channels < 1) return null;
      const end = Math.min(buf.byteLength, off + 8 + size);
      const frames = Math.floor((end - off - 8) / (2 * channels));
      const samples = new Float32Array(frames);
      for (let i = 0; i < frames; i++) samples[i] = v.getInt16(off + 8 + i * 2 * channels, true) / 32768;
      return { sampleRate, samples };
    }
    off += 8 + size + (size & 1);
  }
  return null;
}

/** Empaqueta muestras mono como WAV PCM de 16 bits. */
export function encodePcm16Wav(samples: Float32Array, sampleRate: number): ArrayBuffer {
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(buf);
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, "RIFF"); v.setUint32(4, 36 + samples.length * 2, true); str(8, "WAVE");
  str(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, "data"); v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const x = Math.max(-1, Math.min(1, samples[i]));
    v.setInt16(44 + i * 2, Math.round(x * 32767), true);
  }
  return buf;
}

/** Aplica la voz juvenil a un WAV; si no lo puede leer, devuelve el original sin tocar. */
export async function youthfulVoice(blob: Blob, factor = YOUTH_PITCH_FACTOR): Promise<Blob> {
  try {
    const wav = decodePcm16Wav(await blob.arrayBuffer());
    if (!wav) return blob;
    return new Blob([encodePcm16Wav(shiftVoice(wav.samples, wav.sampleRate, factor), wav.sampleRate)], { type: "audio/wav" });
  } catch {
    return blob;
  }
}
