import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, fail, requirePermissionFromRequest, canAccessStall } from "@/lib/api";
import { PaymentStatus, SaleStatus } from "@prisma/client";
import { reconcileQr } from "@/modules/payments/pey/reconcile";

/** Última consulta a PEY por QR (por instancia): como mucho una cada 15 s por cobro. */
const lastPeyCheck = new Map<string, number>();
const PEY_CHECK_EVERY_MS = 15_000;
const PEY_CHECK_AFTER_MS = 20_000; // primero se le da tiempo al webhook

export const dynamic = "force-dynamic";

/** GET /api/v1/codi/status?saleId= — estado de cobro de una venta (polling). */
export async function GET(req: NextRequest) {
  const auth = await requirePermissionFromRequest(req, "payment:read");
  if ("response" in auth) return auth.response;

  const saleId = req.nextUrl.searchParams.get("saleId");
  if (!saleId) return fail("saleId requerido", 400);

  let sale = await prisma.sale.findUnique({
    where: { id: saleId },
    include: { payments: true, peysQrs: { orderBy: { createdAt: "desc" } } },
  });
  if (!sale || !canAccessStall(auth.principal, sale.stallId)) return fail("Venta no encontrada", 404);

  // Si el webhook de PEY no ha llegado, se le pregunta directo a PEY (respaldo).
  const qr = sale.peysQrs[0];
  const now = Date.now();
  if (
    qr?.codiQrId &&
    sale.status === SaleStatus.PENDING_PAYMENT &&
    now - qr.createdAt.getTime() > PEY_CHECK_AFTER_MS &&
    now - (lastPeyCheck.get(qr.id) ?? 0) > PEY_CHECK_EVERY_MS
  ) {
    lastPeyCheck.set(qr.id, now);
    if (lastPeyCheck.size > 500) {
      const oldest = lastPeyCheck.keys().next().value;
      if (oldest) lastPeyCheck.delete(oldest);
    }
    if ((await reconcileQr(qr.id)) === "paid") {
      sale = await prisma.sale.findUnique({ where: { id: saleId }, include: { payments: true, peysQrs: { orderBy: { createdAt: "desc" } } } });
      if (!sale) return fail("Venta no encontrada", 404);
    }
  }

  // Si hubiera más de un pago CoDi (datos de antes de la corrección), manda el confirmado.
  const codiPayment =
    sale.payments.find((p) => p.method === "CODI" && p.status === PaymentStatus.CONFIRMED) ??
    sale.payments.find((p) => p.method === "CODI");
  const isPaid = codiPayment?.status === PaymentStatus.CONFIRMED;
  // Antes `expiresAt` era la fecha de creación y nada marcaba el QR como vencido,
  // así que la pantalla esperaba para siempre un QR que PEY ya no acepta.
  const lastQr = sale.peysQrs[0];
  const expiresAt =
    lastQr && lastQr.expiration && lastQr.expiration > 0
      ? new Date(lastQr.createdAt.getTime() + lastQr.expiration * 1000)
      : null;
  const qrTimedOut = !isPaid && expiresAt !== null && expiresAt.getTime() < now;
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
          expiresAt,
        }
      : null,
    isPaid,
    /** El cobro ya no se puede pagar (QR vencido, rechazado o venta cancelada). */
    isExpired:
      qrTimedOut ||
      sale.status === "CANCELLED" ||
      codiPayment?.status === PaymentStatus.FAILED ||
      codiPayment?.status === PaymentStatus.EXPIRED ||
      sale.peysQrs[0]?.status === "EXPIRED",
  });
}
