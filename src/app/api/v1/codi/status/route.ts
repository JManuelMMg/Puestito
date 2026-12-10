import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, fail, requirePermissionFromRequest } from "@/lib/api";
import { PaymentStatus } from "@prisma/client";

export const dynamic = "force-dynamic";

/** GET /api/v1/codi/status?saleId= — estado de cobro de una venta (polling). */
export async function GET(req: NextRequest) {
  const auth = await requirePermissionFromRequest(req, "payment:read");
  if ("response" in auth) return auth.response;

  const saleId = req.nextUrl.searchParams.get("saleId");
  if (!saleId) return fail("saleId requerido", 400);

  const sale = await prisma.sale.findUnique({
    where: { id: saleId },
    include: { payments: true, peysQrs: true },
  });
  if (!sale) return fail("Venta no encontrada", 404);

  const codiPayment = sale.payments.find((p) => p.method === "CODI");
  return ok({
    saleId: sale.id,
    status: sale.status,
    paymentStatus: codiPayment?.status ?? null,
    paidAt: codiPayment?.paidAt ?? null,
    qr: sale.peysQrs[0]
      ? {
          id: sale.peysQrs[0].id,
          codiQrId: sale.peysQrs[0].codiQrId,
          qrString: sale.peysQrs[0].qrString,
          amount: sale.peysQrs[0].amount?.toString(),
          expiresAt: sale.peysQrs[0].createdAt,
        }
      : null,
    isPaid: codiPayment?.status === PaymentStatus.CONFIRMED,
  });
}
