import { NextRequest } from "next/server";
import { fail, ok, requirePermissionFromRequest, canAccessStall } from "@/lib/api";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requirePermissionFromRequest(req, "payment:read");
  if ("response" in auth) return auth.response;

  const sessionId = req.nextUrl.searchParams.get("sessionId");
  const saleId = req.nextUrl.searchParams.get("saleId");
  if ((!sessionId && !saleId) || (sessionId && saleId)) {
    return fail("Proporciona sessionId o saleId", 400);
  }
  const paymentFilter = sessionId
    ? { providerRef: sessionId }
    : saleId
      ? { saleId }
      : null;
  if (!paymentFilter) return fail("Proporciona sessionId o saleId", 400);

  const payment = await prisma.payment.findFirst({
    where: {
      provider: "STRIPE",
      method: "CARD",
      ...paymentFilter,
    },
    include: {
      sale: {
        include: {
          items: true,
          stall: { select: { id: true, number: true } },
        },
      },
    },
  });

  if (!payment?.sale) return fail("Pago o venta no encontrados", 404);
  if (!canAccessStall(auth.principal, payment.stallId)) {
    return fail("Sin acceso a ese puesto", 403);
  }

  return ok({
    paymentStatus: payment.status,
    sale: {
      id: payment.sale.id,
      number: payment.sale.number,
      status: payment.sale.status,
      total: payment.sale.total.toString(),
      stallId: payment.sale.stall.id,
      stallLabel: `Puesto ${payment.sale.stall.number}`,
      items: payment.sale.items.map((item) => ({
        name: item.name,
        quantity: Number(item.quantity),
        unitPrice: Number(item.unitPrice),
      })),
    },
  });
}
