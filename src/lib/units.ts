/**
 * Unidades de venta de Puestito (enum Unit de Prisma) y utilidades para
 * vender por peso o volumen: kilos, gramos y litros admiten cantidades
 * decimales (hasta 3 decimales, como en la base de datos).
 */

export const UNIT_LABEL: Record<string, string> = {
  PIECE: "Pieza",
  KILOGRAM: "Kilogramo",
  GRAM: "Gramo",
  LITER: "Litro",
  PACKAGE: "Paquete",
  BOX: "Caja",
  DOZEN: "Docena",
};

export const UNIT_SHORT: Record<string, string> = {
  PIECE: "pza",
  KILOGRAM: "kg",
  GRAM: "g",
  LITER: "L",
  PACKAGE: "paq",
  BOX: "caja",
  DOZEN: "doc",
};

const WEIGHED = new Set(["KILOGRAM", "GRAM", "LITER"]);

/** ¿Se vende por peso o volumen (cantidad decimal)? */
export function isWeighed(unit: string | null | undefined): boolean {
  return !!unit && WEIGHED.has(unit);
}

export function unitLabel(unit: string | null | undefined): string {
  return (unit && UNIT_LABEL[unit]) ?? (unit ?? "").toLowerCase();
}

export function unitShort(unit: string | null | undefined): string {
  return (unit && UNIT_SHORT[unit]) ?? (unit ?? "").toLowerCase();
}

/** Redondea una cantidad a 3 decimales (precisión de la base de datos). */
export function roundQty(qty: number): number {
  return Math.round(qty * 1000) / 1000;
}

/** Importe de una línea redondeado a centavos. */
export function lineTotal(price: number, qty: number): number {
  return Math.round(price * qty * 100) / 100;
}

/** Atajos de cantidad para la báscula según la unidad. */
export function weightPresets(unit: string): { value: number; label: string }[] {
  if (unit === "GRAM") {
    return [100, 250, 500, 750, 1000].map((g) => ({ value: g, label: `${g} g` }));
  }
  const u = unit === "LITER" ? "L" : "kg";
  return [
    { value: 0.25, label: `¼ ${u}` },
    { value: 0.5, label: `½ ${u}` },
    { value: 0.75, label: `¾ ${u}` },
    { value: 1, label: `1 ${u}` },
    { value: 1.5, label: `1½ ${u}` },
    { value: 2, label: `2 ${u}` },
  ];
}

/**
 * Cantidad legible: "0.750 kg", "250 g", "1.5 L", "3 pza".
 * Para kilos menores a 1 también indica los gramos: "0.750 kg (750 g)".
 */
export function formatQty(qty: number, unit?: string | null, opts: { grams?: boolean } = {}): string {
  if (!isWeighed(unit)) {
    const n = Number.isInteger(qty) ? String(qty) : qty.toFixed(3).replace(/0+$/, "").replace(/\.$/, "");
    return unit ? `${n} ${unitShort(unit)}` : n;
  }
  if (unit === "GRAM") return `${Math.round(qty)} g`;
  const short = unitShort(unit);
  const base = `${qty.toFixed(3)} ${short}`;
  if (opts.grams && unit === "KILOGRAM" && qty < 1) return `${base} (${Math.round(qty * 1000)} g)`;
  return base;
}

/** Paso de los botones +/− del carrito: ½ kg o ½ L, 100 g, o una pieza. */
export function qtyStep(unit: string | null | undefined): number {
  if (unit === "GRAM") return 100;
  return isWeighed(unit) ? 0.5 : 1;
}

/**
 * "Dame $30 de jitomate": cantidad cuyo importe no pase del monto pedido.
 * Con 3 decimales no siempre se llega al centavo exacto, así que se usa la
 * cantidad más grande cuyo importe redondeado sea menor o igual al monto.
 */
export function qtyForAmount(amount: number, price: number): number {
  if (!(amount > 0) || !(price > 0)) return 0;
  let qty = Math.floor((amount / price) * 1000) / 1000;
  while (qty > 0 && lineTotal(price, qty) > amount) qty = roundQty(qty - 0.001);
  // Si el siguiente milésimo da exactamente el monto, se prefiere.
  const next = roundQty(qty + 0.001);
  if (lineTotal(price, next) === Math.round(amount * 100) / 100) return next;
  return qty;
}
