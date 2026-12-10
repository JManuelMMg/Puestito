import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, fail, requirePrincipalFromRequest, canAccessStall } from "@/lib/api";
import { Prisma, SaleStatus } from "@prisma/client";

export const dynamic = "force-dynamic";

function startOfTodayMx() {
  // America/Mexico_City ≈ UTC-6 (sin DST desde 2022)
  const now = new Date();
  const mx = new Date(now.getTime() - 6 * 3600_000);
  mx.setUTCHours(0, 0, 0, 0);
  return new Date(mx.getTime() + 6 * 3600_000);
}
function startOfTomorrowMx() {
  return new Date(startOfTodayMx().getTime() + 24 * 3600_000);
}

/** GET /api/v1/dashboard?stallId= — resumen del día para el vendedor */
export async function GET(req: NextRequest) {
  const auth = await requirePrincipalFromRequest(req);
  if ("response" in auth) return auth.response;

  const stallId = req.nextUrl.searchParams.get("stallId");
  let effectiveStallIds = auth.principal.stallIds;
  if (stallId) {
    if (!canAccessStall(auth.principal, stallId)) {
      return fail("Sin acceso a ese puesto", 403);
    }
    effectiveStallIds = [stallId];
  }
  if (effectiveStallIds.length === 0) {
    return ok({ stalls: [], today: null });
  }

  const todayStart = startOfTodayMx();
  const tomorrowStart = startOfTomorrowMx();
  const yesterdayStart = new Date(todayStart.getTime() - 24 * 3600_000);

  const baseWhere = {
    stallId: { in: effectiveStallIds },
    status: { in: [SaleStatus.PAID, SaleStatus.PARTIALLY_REFUNDED] as SaleStatus[] },
  };

  const [todayAgg, yesterdayAgg, recentSales, openSession, stalls] = await Promise.all([
    prisma.sale.aggregate({
      where: { ...baseWhere, createdAt: { gte: todayStart, lt: tomorrowStart } },
      _sum: { total: true },
      _count: { id: true },
    }),
    prisma.sale.aggregate({
      where: { ...baseWhere, createdAt: { gte: yesterdayStart, lt: todayStart } },
      _sum: { total: true },
      _count: { id: true },
    }),
    prisma.sale.findMany({
      where: { stallId: { in: effectiveStallIds } },
      include: { payments: { select: { method: true, amount: true, status: true } }, stall: { select: { number: true } } },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
    prisma.cashSession.findFirst({
      where: { stallId: { in: effectiveStallIds }, status: "OPEN" },
      orderBy: { openedAt: "desc" },
    }),
    prisma.stall.findMany({
      where: { id: { in: effectiveStallIds } },
      select: { id: true, number: true, name: true, status: true, marketId: true, promotion: true },
    }),
  ]);

  // Desglose por método de pago hoy
  const payments = await prisma.payment.findMany({
    where: {
      stallId: { in: effectiveStallIds },
      status: "CONFIRMED",
      paidAt: { gte: todayStart, lt: tomorrowStart },
    },
    select: { method: true, amount: true },
  });
  const byMethod = payments.reduce<Record<string, Prisma.Decimal>>((acc, p) => {
    acc[p.method] = (acc[p.method] ?? new Prisma.Decimal(0)).plus(p.amount);
    return acc;
  }, {});

  return ok({
    stalls,
    openSession,
    today: {
      total: todayAgg._sum.total?.toString() ?? "0",
      count: todayAgg._count.id,
      codi: byMethod.CODI?.toString() ?? "0",
      cash: byMethod.CASH?.toString() ?? "0",
      mixed: byMethod.MIXED?.toString() ?? "0",
    },
    yesterday: {
      total: yesterdayAgg._sum.total?.toString() ?? "0",
      count: yesterdayAgg._count.id,
    },
    recentSales,
  });
}
