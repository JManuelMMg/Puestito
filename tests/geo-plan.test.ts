import { test } from "node:test";
import assert from "node:assert/strict";
import {
  polygonAreaM2,
  polygonDimensions,
  pointInPolygon,
  rectangleAround,
  rotatePolygon,
  polygonCenter,
} from "../src/lib/geo.ts";

const center = { lat: 19.4326, lng: -99.1332 };

test("un rectángulo de 3 × 4 m mide 12 m² y conserva frente y fondo", () => {
  const r = rectangleAround(center, 3, 4);
  assert.ok(Math.abs(polygonAreaM2(r) - 12) < 0.01);
  const d = polygonDimensions(r);
  assert.ok(Math.abs(d.width - 3) < 0.01);
  assert.ok(Math.abs(d.length - 4) < 0.01);
});

test("girar el puesto no cambia su área ni sus medidas", () => {
  const r = rotatePolygon(rectangleAround(center, 2.5, 6), 37);
  assert.ok(Math.abs(polygonAreaM2(r) - 15) < 0.01);
  const d = polygonDimensions(r);
  assert.ok(Math.abs(d.width - 2.5) < 0.01 && Math.abs(d.length - 6) < 0.01);
});

test("el centro cae dentro y un punto a 5 m queda fuera", () => {
  const r = rectangleAround(center, 3, 3, 20);
  assert.equal(pointInPolygon(polygonCenter(r), r), true);
  assert.equal(pointInPolygon({ lat: center.lat + 5 / 111_320, lng: center.lng }, r), false);
});
