import { Prisma } from "@prisma/client";

export function toStripeMinorUnits(amount: Prisma.Decimal): number {
  const minorUnits = amount.mul(100);
  if (!minorUnits.isInteger()) {
    throw new Error("El monto debe tener como máximo dos decimales");
  }

  const value = minorUnits.toNumber();
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new Error("El monto de Stripe debe ser un entero positivo seguro");
  }
  return value;
}
