import { pointInPolygon, polygonAreaM2, simplifyPolygon, toMeters, type LatLngPoint } from "./geo.ts";

/**
 * Contornos de mercados tomados de OpenStreetMap (Nominatim y Overpass).
 * Google Maps no entrega el contorno de edificios en México (Geocoding devuelve
 * `buildings` vacío), y en OSM la mayoría de los mercados están dibujados como
 * `amenity=marketplace`. Solo se envían las coordenadas públicas del mercado.
 */

export interface OutlineCandidate {
  id: string;
  name: string | null;
  kind: "mercado" | "edificio";
  polygon: LatLngPoint[];
  areaM2: number;
  containsPoint: boolean;
  distanceM: number;
}

type OsmGeom = { lat: number; lon: number }[];
export type OsmElement = {
  type: "way" | "relation";
  id: number;
  tags?: Record<string, string>;
  geometry?: OsmGeom;
  members?: { role: string; geometry?: OsmGeom }[];
};

const MIN_AREA_M2 = 40;

/** Metros del punto al borde del polígono (0 si está dentro). */
function distanceToPolygon(at: LatLngPoint, poly: LatLngPoint[]): number {
  if (pointInPolygon(at, poly)) return 0;
  const pts = poly.map((q) => toMeters(q, at));
  let best = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const dx = b.x - a.x, dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, -(a.x * dx + a.y * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(a.x + t * dx, a.y + t * dy));
  }
  return best;
}
const MAX_AREA_M2 = 400_000;

function ringOf(el: OsmElement): LatLngPoint[] | null {
  let geom: OsmGeom | undefined = el.geometry;
  if (el.type === "relation") {
    // Multipolígono: el anillo exterior más grande.
    const outers = (el.members ?? []).filter((m) => m.role === "outer" && m.geometry && m.geometry.length >= 4);
    geom = outers.sort((a, b) => b.geometry!.length - a.geometry!.length)[0]?.geometry;
  }
  if (!geom || geom.length < 4) return null;
  const first = geom[0], last = geom[geom.length - 1];
  if (first.lat !== last.lat || first.lon !== last.lon) return null; // solo áreas cerradas
  return geom.map((g) => ({ lat: g.lat, lng: g.lon }));
}

/** Convierte la respuesta de Overpass en candidatos ordenados: primero el que contiene el punto. */
export function parseOverpass(json: { elements?: OsmElement[] }, at: LatLngPoint): OutlineCandidate[] {
  const seen = new Set<string>();
  const out: OutlineCandidate[] = [];
  for (const el of json.elements ?? []) {
    const key = `${el.type}/${el.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const ring = ringOf(el);
    if (!ring) continue;
    const polygon = simplifyPolygon(ring);
    if (polygon.length < 3) continue;
    const areaM2 = polygonAreaM2(polygon);
    if (areaM2 < MIN_AREA_M2 || areaM2 > MAX_AREA_M2) continue;
    const isMarket = el.tags?.amenity === "marketplace";
    const containsPoint = pointInPolygon(at, polygon);
    // Edificios sueltos solo cuentan si el punto cae dentro (si no, son vecinos).
    if (!isMarket && !containsPoint) continue;
    out.push({
      id: key,
      name: el.tags?.name ?? null,
      kind: isMarket ? "mercado" : "edificio",
      polygon,
      areaM2: Math.round(areaM2),
      containsPoint,
      distanceM: Math.round(distanceToPolygon(at, polygon)),
    });
  }
  return out
    .sort((a, b) =>
      Number(b.containsPoint) - Number(a.containsPoint) ||
      Number(b.kind === "mercado") - Number(a.kind === "mercado") ||
      a.distanceM - b.distanceM,
    )
    .slice(0, 8);
}

/** Servidores públicos de Overpass que respondían al hacer este cambio (dic 2026). */
const OVERPASS = [
  "https://overpass-api.de/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
];
const NOMINATIM = "https://nominatim.openstreetmap.org";
const HEADERS = { "User-Agent": "Puestito/1.0 (plano de mercados)", "Accept-Language": "es" };
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

async function overpass(at: LatLngPoint, radiusM: number, signal: AbortSignal): Promise<OsmElement[]> {
  const lat = at.lat.toFixed(6), lng = at.lng.toFixed(6);
  const query =
    `[out:json][timeout:15];(` +
    `way["amenity"="marketplace"](around:${radiusM},${lat},${lng});` +
    `relation["amenity"="marketplace"](around:${radiusM},${lat},${lng});` +
    `way["building"](around:40,${lat},${lng});` +
    `);out geom tags;`;
  const ask = async (url: string) => {
    const res = await fetch(url, { method: "POST", body: new URLSearchParams({ data: query }), headers: HEADERS, signal, cache: "no-store" });
    if (!res.ok) throw new Error(`overpass ${res.status}`);
    // Algunos espejos contestan 200 con una página de error en HTML: eso no cuenta.
    const json = await res.json().catch(() => null);
    if (!json || !Array.isArray(json.elements)) throw new Error("overpass sin datos");
    return json.elements as OsmElement[];
  };
  return Promise.any(OVERPASS.map(ask));
}

type NominatimHit = {
  osm_type: string;
  osm_id: number;
  category: string;
  type: string;
  name?: string;
  geojson?: { type: string; coordinates: unknown };
};

/** Pasa un resultado de Nominatim al mismo formato que Overpass. */
function fromNominatim(h: NominatimHit): OsmElement | null {
  const g = h.geojson;
  let ring: number[][] | undefined;
  if (g?.type === "Polygon") ring = (g.coordinates as number[][][])[0];
  else if (g?.type === "MultiPolygon") {
    ring = (g.coordinates as number[][][][]).map((poly) => poly[0]).sort((a, b) => b.length - a.length)[0];
  }
  if (!ring) return null;
  const tags: Record<string, string> = {};
  if (h.name) tags.name = h.name;
  if (h.category === "amenity" && h.type === "marketplace") tags.amenity = "marketplace";
  else tags.building = "yes";
  return { type: h.osm_type === "relation" ? "relation" : "way", id: h.osm_id, tags, geometry: ring.map(([lon, lat]) => ({ lat, lon })) };
}

/** Búsqueda rápida de mercados con nombre en la zona (≈0.5 s). Respeta 1 consulta por segundo. */
async function nominatim(at: LatLngPoint, names: string[], signal: AbortSignal): Promise<OsmElement[]> {
  const d = 0.0045; // ≈ 500 m
  const viewbox = [at.lng - d, at.lat + d, at.lng + d, at.lat - d].join(",");
  const out: OsmElement[] = [];
  for (const [i, q] of names.entries()) {
    if (i > 0) await sleep(1100);
    const u = `${NOMINATIM}/search?format=jsonv2&polygon_geojson=1&limit=10&bounded=1&viewbox=${viewbox}&q=${encodeURIComponent(q)}`;
    const res = await fetch(u, { headers: HEADERS, signal, cache: "no-store" });
    if (!res.ok) continue;
    const hits = (await res.json().catch(() => [])) as NominatimHit[];
    for (const h of hits) {
      const el = fromNominatim(h);
      if (el) out.push(el);
    }
  }
  return out;
}

/**
 * Busca contornos alrededor de `at`. Nominatim responde rápido con el mercado por nombre;
 * Overpass agrega naves y edificios vecinos, pero se le espera poco porque los servidores
 * públicos a veces tardan. Lanza error solo si no se pudo consultar ninguna fuente.
 */
export async function fetchMarketOutlines(at: LatLngPoint, opts: { name?: string; radiusM?: number } = {}): Promise<OutlineCandidate[]> {
  const controller = new AbortController();
  const hardStop = setTimeout(() => controller.abort(), 20_000);
  try {
    const slow = overpass(at, opts.radiusM ?? 300, controller.signal).then(
      (els) => ({ ok: true as const, els }),
      () => ({ ok: false as const, els: [] as OsmElement[] }),
    );
    const name = opts.name?.trim();
    const names = ["mercado", ...(name && !/^mercado$/i.test(name) ? [name] : [])];
    const fast = await nominatim(at, names, controller.signal).then(
      (els) => ({ ok: true as const, els }),
      () => ({ ok: false as const, els: [] as OsmElement[] }),
    );
    // Con un resultado rápido basta esperar un poco más; sin nada, se le da más tiempo a Overpass.
    const waitMs = fast.els.length ? 3_000 : 12_000;
    const late = await Promise.race([slow, sleep(waitMs).then(() => ({ ok: false as const, els: [] as OsmElement[] }))]);
    if (!fast.ok && !late.ok) throw new Error("sin respuesta de OpenStreetMap");
    return parseOverpass({ elements: [...late.els, ...fast.els] }, at);
  } finally {
    clearTimeout(hardStop);
    controller.abort();
  }
}
