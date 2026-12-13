import { test } from "node:test";
import assert from "node:assert/strict";
import { simplifyPolygon, polygonAreaM2, fromMeters } from "../src/lib/geo.ts";
import { parseOverpass, type OsmElement } from "../src/lib/market-outline.ts";

const O = { lat: 19.35, lng: -99.16 };

/** Círculo de radio r metros con n puntos, cerrado como en OSM. */
function circle(r: number, n: number) {
  const pts = Array.from({ length: n }, (_, i) => fromMeters({ x: r * Math.cos((2 * Math.PI * i) / n), y: r * Math.sin((2 * Math.PI * i) / n) }, O));
  return [...pts, pts[0]];
}

test("simplifica a 40 vértices o menos sin perder el área", () => {
  const ring = circle(60, 400);
  const s = simplifyPolygon(ring, 40);
  assert.ok(s.length <= 40 && s.length >= 8, `vértices ${s.length}`);
  const full = polygonAreaM2(ring.slice(0, -1));
  assert.ok(Math.abs(polygonAreaM2(s) - full) / full < 0.03);
});

test("quita el punto de cierre repetido y deja intactos los contornos chicos", () => {
  const sq = [fromMeters({ x: 0, y: 0 }, O), fromMeters({ x: 50, y: 0 }, O), fromMeters({ x: 50, y: 80 }, O), fromMeters({ x: 0, y: 80 }, O)];
  assert.equal(simplifyPolygon([...sq, sq[0]]).length, 4);
});

const geom = (pts: { lat: number; lng: number }[]) => pts.map((p) => ({ lat: p.lat, lon: p.lng }));
const rect = (x0: number, y0: number, w: number, h: number) => {
  const p = [fromMeters({ x: x0, y: y0 }, O), fromMeters({ x: x0 + w, y: y0 }, O), fromMeters({ x: x0 + w, y: y0 + h }, O), fromMeters({ x: x0, y: y0 + h }, O)];
  return geom([...p, p[0]]);
};

test("ordena primero el mercado que contiene el punto y descarta edificios vecinos", () => {
  const json: { elements: OsmElement[] } = {
    elements: [
      { type: "way", id: 1, tags: { amenity: "marketplace", name: "Nave lejana" }, geometry: rect(150, 150, 40, 40) },
      { type: "way", id: 2, tags: { amenity: "marketplace", name: "Mercado central" }, geometry: rect(-50, -40, 100, 80) },
      { type: "way", id: 3, tags: { building: "yes" }, geometry: rect(200, 0, 20, 20) },
      { type: "way", id: 4, tags: { amenity: "marketplace" }, geometry: rect(0, 0, 3, 3) },
    ],
  };
  const c = parseOverpass(json, O);
  assert.deepEqual(c.map((x) => x.name), ["Mercado central", "Nave lejana"]);
  assert.equal(c[0].containsPoint, true);
  assert.ok(Math.abs(c[0].areaM2 - 8000) < 40, `área ${c[0].areaM2}`);
});

test("toma el anillo exterior de un multipolígono e ignora áreas abiertas", () => {
  const open = rect(-10, -10, 20, 20).slice(0, -1);
  const c = parseOverpass({
    elements: [
      { type: "relation", id: 9, tags: { amenity: "marketplace", name: "Con patio" }, members: [{ role: "outer", geometry: rect(-30, -30, 60, 60) }, { role: "inner", geometry: rect(-5, -5, 10, 10) }] },
      { type: "way", id: 10, tags: { amenity: "marketplace", name: "Abierto" }, geometry: open },
    ],
  }, O);
  assert.deepEqual(c.map((x) => x.name), ["Con patio"]);
});
