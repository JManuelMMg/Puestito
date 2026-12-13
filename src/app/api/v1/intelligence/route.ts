import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { table } from "@/lib/db-table";
import { ok, parseBody, requirePermissionFromRequest } from "@/lib/api";
import { verifyCsrf } from "@/lib/security";
import { Prisma, SaleStatus } from "@prisma/client";

export const dynamic = "force-dynamic";

const askSchema = z.object({
  question: z.string().min(3).max(500),
  marketId: z.string().optional(),
  stallId: z.string().optional(),
});

/**
 * POST /api/v1/intelligence — asistente comercial.
 * Traduce preguntas en español a consultas agregadas REALES sobre PostgreSQL.
 * Nunca inventa cifras; si no puede responder con datos, lo dice.
 */
export async function POST(req: NextRequest) {
  const auth = await requirePermissionFromRequest(req, "analytics:read");
  if ("response" in auth) return auth.response;

  // Verificar CSRF token
  const csrfError = verifyCsrf(req, auth.principal.userId);
  if (csrfError) return csrfError;

  const { data, error } = await parseBody(req, askSchema);
  if (error) return error;

  const q = data.question.toLowerCase();
  const stallFilter =
    !auth.principal.isSuperAdmin && auth.principal.stallIds.length
      ? { stallId: { in: auth.principal.stallIds } }
      : {};
  const baseWhere: Prisma.SaleWhereInput = {
    status: { in: [SaleStatus.PAID, SaleStatus.PARTIALLY_REFUNDED] },
    ...(data.marketId ? { marketId: data.marketId } : {}),
    ...(data.stallId ? { stallId: data.stallId } : {}),
    ...stallFilter,
  };

  const now = new Date();
  const dayStart = new Date(now); dayStart.setHours(0, 0, 0, 0);
  const weekStart = new Date(now); weekStart.setDate(weekStart.getDate() - 7);
  const monthStart = new Date(now); monthStart.setDate(monthStart.getDate() - 30);

  let answer = "";
  const intents: { test: RegExp; run: () => Promise<string> }[] = [
    {
      test: /(cuánto|cuanto|ventas?).*(hoy|semana|mes)/,
      run: async () => {
        const period = /semana/.test(q) ? weekStart : /mes/.test(q) ? monthStart : dayStart;
        const label = /semana/.test(q) ? "esta semana" : /mes/.test(q) ? "este mes" : "hoy";
        const agg = await prisma.sale.aggregate({
          where: { ...baseWhere, createdAt: { gte: period } },
          _sum: { total: true }, _count: { id: true },
        });
        const total = Number(agg._sum.total ?? 0).toLocaleString("es-MX", { style: "currency", currency: "MXN" });
        return `Vendiste ${total} en ${label} con ${agg._count.id} operaciones.`;
      },
    },
    {
      test: /producto.*(vend|top|más|mas)/,
      run: async () => {
        const top = await prisma.saleItem.groupBy({
          by: ["name"],
          where: { sale: baseWhere },
          _sum: { quantity: true },
          orderBy: { _sum: { quantity: "desc" } },
          take: 1,
        });
        return top.length
          ? `Tu producto más vendido es ${top[0].name} (${top[0]._sum.quantity} unidades).`
          : "Aún no hay ventas registradas para responder eso.";
      },
    },
    {
      test: /a qué hora|hora.*(vendo|venta|más|mas)/,
      run: async () => {
        const rows = await prisma.$queryRaw<{ hour: number; total: Prisma.Decimal }[]>`
          SELECT EXTRACT(HOUR FROM "createdAt" AT TIME ZONE 'America/Mexico_City')::int AS hour,
                 SUM("total")::numeric AS total
          FROM ${table("Sale")}
          WHERE "status" IN ('PAID','PARTIALLY_REFUNDED')
            ${data.stallId ? Prisma.sql`AND "stallId" = ${data.stallId}` : Prisma.empty}
            ${data.marketId ? Prisma.sql`AND "marketId" = ${data.marketId}` : Prisma.empty}
          GROUP BY hour ORDER BY total DESC LIMIT 1
        `;
        return rows.length
          ? `Tu hora con más ventas es alrededor de las ${rows[0].hour}:00.`
          : "No hay suficiente historial para detectar tu horario pico.";
      },
    },
    {
      test: /ticket|promedio/,
      run: async () => {
        const agg = await prisma.sale.aggregate({
          where: { ...baseWhere, createdAt: { gte: monthStart } },
          _avg: { total: true },
        });
        return `Tu ticket promedio del último mes es $${Number(agg._avg.total ?? 0).toFixed(2)} MXN.`;
      },
    },
    {
      test: /inventario|stock|quedan?/,
      run: async () => {
        const stallIds = data.stallId
          ? [data.stallId]
          : auth.principal.stallIds.length
            ? auth.principal.stallIds
            : undefined;
        const invs = await prisma.inventory.findMany({
          where: { product: { status: "ACTIVE", ...(stallIds ? { stallId: { in: stallIds } } : {}) } },
          include: { product: { select: { name: true, stockMin: true } } },
          take: 100,
        });
        const low = invs.filter(
          (i) => i.product.stockMin != null && i.quantity.lte(i.product.stockMin),
        );
        return low.length
          ? `Tienes ${low.length} productos con stock bajo: ${low.slice(0, 5).map((i) => i.product.name).join(", ")}.`
          : "No detecté productos con stock bajo.";
      },
    },
  ];

  for (const intent of intents) {
    if (intent.test.test(q)) {
      try {
        answer = await intent.run();
      } catch {
        answer = "No pude consultar esa información con los datos disponibles.";
      }
      break;
    }
  }
  if (!answer) {
    answer =
      "Puedo responder preguntas como: ¿cuánto vendí hoy/esta semana?, ¿cuál fue mi producto más vendido?, ¿a qué hora vendo más?, ¿cuál es mi ticket promedio? o ¿qué productos tienen poco stock?";
  }

  return ok({ answer, question: data.question });
}
