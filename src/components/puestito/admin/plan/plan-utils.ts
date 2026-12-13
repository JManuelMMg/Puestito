import type { LatLngPoint } from "@/lib/geo";

export type PlanSpaceDraft = { key: string; number: string; zone: string; polygon: LatLngPoint[] };

let seq = 0;
export const newKey = () => `s${Date.now().toString(36)}${(seq++).toString(36)}`;

/**
 * Siguiente número libre a partir de `from`: "12" → "13", "A-07" → "A-08", "B" → "B1".
 * Salta los que ya existen en el plano.
 */
export function nextNumber(taken: Iterable<string>, from: string): string {
  const used = new Set([...taken].map((n) => n.toUpperCase()));
  const m = /^(.*?)(\d+)$/.exec(from.trim().toUpperCase());
  const prefix = m ? m[1] : from.trim().toUpperCase();
  let n = m ? Number(m[2]) : 0;
  const width = m ? m[2].length : 1;
  for (let i = 0; i < 10_000; i++) {
    n += 1;
    const candidate = `${prefix}${String(n).padStart(width, "0")}`;
    if (!used.has(candidate)) return candidate;
  }
  return `${prefix}${Date.now() % 10_000}`;
}

/**
 * Copia el polígono pegado a un lado. Para los puestos rectangulares que crea el editor,
 * el primer lado (vértice 0 → 1) es el frente y el segundo (1 → 2) es el fondo.
 */
export function shiftAlongEdge(poly: LatLngPoint[], edge: 0 | 1, times = 1): LatLngPoint[] {
  const a = poly[edge];
  const b = poly[(edge + 1) % poly.length];
  const d = { lat: (b.lat - a.lat) * times, lng: (b.lng - a.lng) * times };
  return poly.map((p) => ({ lat: p.lat + d.lat, lng: p.lng + d.lng }));
}

/** Todos los números del plano en mayúsculas, para revisar repetidos. */
export function duplicateNumbers(spaces: PlanSpaceDraft[]): string[] {
  const seen = new Map<string, number>();
  for (const s of spaces) seen.set(s.number.trim().toUpperCase(), (seen.get(s.number.trim().toUpperCase()) ?? 0) + 1);
  return [...seen].filter(([n, c]) => n && c > 1).map(([n]) => n);
}

export const fmtM = (v: number) => (v >= 10 ? v.toFixed(1) : v.toFixed(2)).replace(/\.?0+$/, "");
