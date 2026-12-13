import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { table } from "@/lib/db-table";
import { ok, requirePermissionFromRequest } from "@/lib/api";
import { Prisma } from "@prisma/client";

export const dynamic = "force-dynamic";

/**
 * GET /api/v1/analytics?marketId=&stallId=&from=&to=
 * Agregaciones reales sobre PostgreSQL (sin datos inventados).
 */
export async function GET(req: NextRequest) {
  const auth = await requirePermissionFromRequest(req, "analytics:read");
  if ("response" in auth) return auth.response;

  const p = req.nextUrl.searchParams;
  const marketId = p.get("marketId") ?? undefined;
  const stallId = p.get("stallId") ?? undefined;
  const from = p.get("from") ? new Date(p.get("from")!) : new Date(Date.now() - 30 * 86400_000);
  const to = p.get("to") ? new Date(p.get("to")!) : new Date();

  const where: Prisma.SaleWhereInput = {
    createdAt: { gte: from, lte: to },
    status: { in: ["PAID", "PARTIALLY_REFUNDED"] },
    ...(marketId ? { marketId } : {}),
    ...(stallId ? { stallId } : {}),
    ...(!auth.principal.isSuperAdmin &&
    auth.principal.stallIds.length > 0 &&
    !auth.principal.roles.some((r) => ["SUPER_ADMIN", "ORGANIZATION_ADMIN", "MARKET_ADMIN", "MARKET_SUPERVISOR", "ANALYST"].includes(r))
      ? { stallId: { in: auth.principal.stallIds } }
      : {}),
  };

  const [totals, byDay, byMethod, topProducts, byStall] = await Promise.all([
    prisma.sale.aggregate({
      where,
      _sum: { total: true },
      _count: { id: true },
      _avg: { total: true },
    }),
    prisma.$queryRaw<{ day: string; total: Prisma.Decimal; count: bigint }[]>`
      SELECT to_char("createdAt" AT TIME ZONE 'America/Mexico_City', 'YYYY-MM-DD') AS day,
             SUM("total")::numeric AS total, COUNT(*)::bigint AS count
      FROM ${table("Sale")}
      WHERE "createdAt" >= ${from} AND "createdAt" <= ${to}
        AND "status" IN ('PAID','PARTIALLY_REFUNDED')
        ${marketId ? Prisma.sql`AND "marketId" = ${marketId}` : Prisma.empty}
        ${stallId ? Prisma.sql`AND "stallId" = ${stallId}` : Prisma.empty}
      GROUP BY day ORDER BY day
    `,
    prisma.payment.groupBy({
      by: ["method"],
      where: { status: "CONFIRMED", sale: { createdAt: { gte: from, lte: to } }, ...(marketId ? { stall: { marketId } } : {}), ...(stallId ? { stallId } : {}) },
      _sum: { amount: true },
      _count: { id: true },
    }),
    prisma.saleItem.groupBy({
      by: ["name"],
      where: { sale: where },
      _sum: { quantity: true, total: true },
      orderBy: { _sum: { quantity: "desc" } },
      take: 10,
    }),
    prisma.sale.groupBy({
      by: ["stallId"],
      where,
      _sum: { total: true },
      _count: { id: true },
    }),
  ]);

  return ok({
    totals: {
      revenue: totals._sum.total?.toString() ?? "0",
      salesCount: totals._count.id,
      avgTicket: totals._avg.total?.toString() ?? "0",
    },
    byDay: byDay.map((d) => ({ day: d.day, total: d.total.toString(), count: Number(d.count) })),
    byMethod: byMethod.map((m) => ({ method: m.method, total: m._sum.amount?.toString() ?? "0", count: m._count.id })),
    topProducts: topProducts.map((t) => ({ name: t.name, quantity: t._sum.quantity?.toString() ?? "0", total: t._sum.total?.toString() ?? "0" })),
    byStall: byStall.map((s) => ({ stallId: s.stallId, total: s._sum.total?.toString() ?? "0", count: s._count.id })),
  });
}
