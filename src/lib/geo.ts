/** Distancia en metros entre dos puntos (fórmula de haversine). */
export function distanceMeters(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/**
 * Qué tan lejos del mercado puede marcar su puesto un comerciante.
 * Cubre mercados grandes y tianguis sobre calles, pero impide ubicar el puesto en otro lugar.
 */
export const MAX_STALL_DISTANCE_M = 400;

// ─── Plano del mercado: polígonos sobre el mapa ───────────────────────────────
// A la escala de un mercado (cientos de metros) la Tierra es plana: se proyecta cada punto
// a metros alrededor de un origen y ahí se mide. El error es de milímetros.

export type LatLngPoint = { lat: number; lng: number };

const M_PER_DEG_LAT = 111_320;

/** Convierte a metros (x = este, y = norte) respecto a `origin`. */
export function toMeters(p: LatLngPoint, origin: LatLngPoint): { x: number; y: number } {
  return {
    x: (p.lng - origin.lng) * M_PER_DEG_LAT * Math.cos((origin.lat * Math.PI) / 180),
    y: (p.lat - origin.lat) * M_PER_DEG_LAT,
  };
}

export function fromMeters(m: { x: number; y: number }, origin: LatLngPoint): LatLngPoint {
  return {
    lat: origin.lat + m.y / M_PER_DEG_LAT,
    lng: origin.lng + m.x / (M_PER_DEG_LAT * Math.cos((origin.lat * Math.PI) / 180)),
  };
}

/** Área en m² (fórmula del zapato). */
export function polygonAreaM2(poly: LatLngPoint[]): number {
  if (poly.length < 3) return 0;
  const o = poly[0];
  const pts = poly.map((p) => toMeters(p, o));
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    s += a.x * b.y - b.x * a.y;
  }
  return Math.abs(s) / 2;
}

/** Centro del polígono (promedio de vértices: suficiente para poner el pin del puesto). */
export function polygonCenter(poly: LatLngPoint[]): LatLngPoint {
  const n = poly.length || 1;
  return { lat: poly.reduce((s, p) => s + p.lat, 0) / n, lng: poly.reduce((s, p) => s + p.lng, 0) / n };
}

/** Frente × fondo en metros: el rectángulo más ajustado que contiene al polígono. */
export function polygonDimensions(poly: LatLngPoint[]): { width: number; length: number } {
  if (poly.length < 2) return { width: 0, length: 0 };
  const o = poly[0];
  const pts = poly.map((p) => toMeters(p, o));
  let best = { area: Infinity, width: 0, length: 0 };
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    const c = Math.cos(-ang);
    const s = Math.sin(-ang);
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const p of pts) {
      const x = p.x * c - p.y * s;
      const y = p.x * s + p.y * c;
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    }
    const w = maxX - minX;
    const h = maxY - minY;
    if (w * h < best.area) best = { area: w * h, width: Math.min(w, h), length: Math.max(w, h) };
  }
  return { width: best.width, length: best.length };
}

/** ¿El punto cae dentro del polígono? (ray casting) */
export function pointInPolygon(p: LatLngPoint, poly: LatLngPoint[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.lat > p.lat !== b.lat > p.lat && p.lng < ((b.lng - a.lng) * (p.lat - a.lat)) / (b.lat - a.lat) + a.lng) {
      inside = !inside;
    }
  }
  return inside;
}

/**
 * Rectángulo de `width` × `length` metros centrado en `center`, girado `rotationDeg`
 * (0 = el frente mira al norte). Así se dibuja un puesto de medidas conocidas en un toque.
 */
export function rectangleAround(center: LatLngPoint, width: number, length: number, rotationDeg = 0): LatLngPoint[] {
  const r = (rotationDeg * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return [
    [-width / 2, -length / 2],
    [width / 2, -length / 2],
    [width / 2, length / 2],
    [-width / 2, length / 2],
  ].map(([x, y]) => fromMeters({ x: x * c - y * s, y: x * s + y * c }, center));
}

/** Gira un polígono `deg` grados sobre su centro. */
export function rotatePolygon(poly: LatLngPoint[], deg: number): LatLngPoint[] {
  const o = polygonCenter(poly);
  const r = (deg * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return poly.map((p) => {
    const m = toMeters(p, o);
    return fromMeters({ x: m.x * c - m.y * s, y: m.x * s + m.y * c }, o);
  });
}

/** Mueve un polígono para que su centro quede en `to`. */
export function movePolygon(poly: LatLngPoint[], to: LatLngPoint): LatLngPoint[] {
  const o = polygonCenter(poly);
  return poly.map((p) => ({ lat: p.lat + (to.lat - o.lat), lng: p.lng + (to.lng - o.lng) }));
}

/** Límites que acepta el servidor para un plano. */
export const PLAN_LIMITS = {
  maxSpaces: 1500,
  maxVertices: 40,
  minStallM2: 0.5,
  maxStallM2: 2500,
  /** Ningún vértice puede quedar más lejos que esto del centro del mercado. */
  maxRadiusM: 2000,
} as const;

/**
 * Reduce un contorno a `maxVertices` puntos (Douglas-Peucker en metros), quitando el
 * punto de cierre repetido. Sube la tolerancia hasta que cabe: los contornos de mapas
 * abiertos a veces traen cientos de puntos y el plano acepta pocos.
 */
export function simplifyPolygon(poly: LatLngPoint[], maxVertices: number = PLAN_LIMITS.maxVertices): LatLngPoint[] {
  let ring = poly.slice();
  if (ring.length > 1) {
    const a = ring[0], b = ring[ring.length - 1];
    if (a.lat === b.lat && a.lng === b.lng) ring = ring.slice(0, -1);
  }
  if (ring.length <= maxVertices) return ring;
  const origin = ring[0];
  const pts = ring.map((p) => toMeters(p, origin));

  const dp = (tol: number): number[] => {
    // Se abre el anillo en el punto más lejano al primero para simplificar dos cadenas.
    let far = 0, farD = -1;
    pts.forEach((p, i) => { const d = Math.hypot(p.x - pts[0].x, p.y - pts[0].y); if (d > farD) { farD = d; far = i; } });
    const keep = new Set<number>([0, far]);
    const chain = (from: number, to: number) => {
      const idx: number[] = [];
      for (let i = from; i !== to; i = (i + 1) % pts.length) idx.push(i);
      idx.push(to);
      const stack: [number, number][] = [[0, idx.length - 1]];
      while (stack.length) {
        const [s, e] = stack.pop()!;
        const A = pts[idx[s]], B = pts[idx[e]];
        const len = Math.hypot(B.x - A.x, B.y - A.y) || 1e-9;
        let best = -1, bestD = 0;
        for (let k = s + 1; k < e; k++) {
          const P = pts[idx[k]];
          const d = Math.abs((B.x - A.x) * (A.y - P.y) - (A.x - P.x) * (B.y - A.y)) / len;
          if (d > bestD) { bestD = d; best = k; }
        }
        if (best >= 0 && bestD > tol) { keep.add(idx[best]); stack.push([s, best], [best, e]); }
      }
    };
    chain(0, far);
    chain(far, 0);
    return [...keep].sort((x, y) => x - y);
  };

  let tol = 0.25;
  let idx = dp(tol);
  while (idx.length > maxVertices && tol < 500) { tol *= 1.6; idx = dp(tol); }
  return idx.slice(0, maxVertices).map((i) => ring[i]);
}
