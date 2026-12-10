import { Prisma } from "@prisma/client";

const MXN = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
});

/** Convierte a Decimal de Prisma sin pasar por float en cálculos. */
export function money(value: number | string | Prisma.Decimal): Prisma.Decimal {
  return new Prisma.Decimal(value);
}

export function toCents(value: Prisma.Decimal | number | string): number {
  return Math.round(Number(new Prisma.Decimal(value).times(100)));
}

export function formatMXN(value: Prisma.Decimal | number | string): string {
  return MXN.format(Number(new Prisma.Decimal(value)));
}

export function add(...values: (Prisma.Decimal | number | string)[]): Prisma.Decimal {
  return values.reduce<Prisma.Decimal>(
    (acc, v) => acc.plus(new Prisma.Decimal(v)),
    new Prisma.Decimal(0),
  );
}
