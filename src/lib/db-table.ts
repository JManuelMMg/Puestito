import { Prisma } from "@prisma/client";

/**
 * Nombre de tabla con su esquema para SQL crudo ($queryRaw).
 * Prisma aplica `?schema=` de DATABASE_URL a sus consultas normales, pero NO al SQL crudo:
 * sin esto, `FROM "Sale"` busca en `public` y falla si la base usa otro esquema (p. ej. `puestito`).
 */
function schemaName(): string {
  try {
    const s = new URL(process.env.DATABASE_URL ?? "").searchParams.get("schema");
    return s && /^[A-Za-z_][A-Za-z0-9_]{0,62}$/.test(s) ? s : "public";
  } catch {
    return "public";
  }
}

const SCHEMA = schemaName();

export function table(name: "Sale" | "SaleItem" | "Payment" | "Product" | "Stall" | "User"): Prisma.Sql {
  return Prisma.raw(`"${SCHEMA}"."${name}"`);
}
