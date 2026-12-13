import { test } from "node:test";
import assert from "node:assert/strict";
import { checkSellerSpace } from "../src/lib/stall-space.ts";
import { fromMeters, rectangleAround } from "../src/lib/geo.ts";

const M = { lat: 19.3527, lng: -99.1616 };
const at = (x: number, y: number) => fromMeters({ x, y }, M);
const boundary = [at(-50, -50), at(50, -50), at(50, 50), at(-50, 50)];
const market = { center: M, boundary };

test("acepta un puesto de 3 × 2 m dentro del mercado y devuelve sus medidas", () => {
  const r = checkSellerSpace({ polygon: rectangleAround(at(10, 10), 3, 2, 0), market, others: [] });
  assert.ok(r.ok);
  assert.ok(Math.abs(r.areaM2 - 6) < 0.1);
  assert.ok(Math.abs(Math.max(r.width, r.length) - 3) < 0.05);
});

test("rechaza puestos fuera del contorno, enormes o encimados con otro", () => {
  const fuera = checkSellerSpace({ polygon: rectangleAround(at(80, 0), 3, 3, 0), market, others: [] });
  assert.equal(fuera.ok, false);
  assert.match(!fuera.ok ? fuera.error : "", /fuera del contorno/);

  const enorme = checkSellerSpace({ polygon: rectangleAround(at(0, 0), 30, 20, 0), market, others: [] });
  assert.equal(enorme.ok, false);

  const otro = { number: "7", polygon: rectangleAround(at(10, 10), 3, 3, 0) };
  const encimado = checkSellerSpace({ polygon: rectangleAround(at(11, 10), 3, 3, 0), market, others: [otro] });
  assert.equal(encimado.ok, false);
  assert.match(!encimado.ok ? encimado.error : "", /puesto 7/);

  const alLado = checkSellerSpace({ polygon: rectangleAround(at(14, 10), 3, 3, 0), market, others: [otro] });
  assert.ok(alLado.ok);
});

test("sin ubicación del mercado no se puede trazar", () => {
  const r = checkSellerSpace({ polygon: rectangleAround(at(0, 0), 3, 3, 0), market: { center: null, boundary: null }, others: [] });
  assert.equal(r.ok, false);
});
