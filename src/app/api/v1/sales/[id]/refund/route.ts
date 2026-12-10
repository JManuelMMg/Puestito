import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ok, fail, parseBody, requirePermissionFromRequest } from "@/lib/api";
import { audit } from "@/lib/audit";
import { verifyCsrf } from "@/lib/security";
import { SaleStatus, PaymentStatus, Prisma } from "@prisma/client";

export const dynamic = "force-dynamic";

const refundSchema = z.object({
  amount: z.number().positive().optional(), // default: total restante
  reason: z.string().max(300).optional(),
  restoreStock: z.boolean().default(false),
});

/** POST /api/v1/sales/[id]/refund — reembolso total o parcial */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requirePermissionFromRequest(req, "sale:refund");
  if ("response" in auth) return auth.response;

  // Verificar CSRF token
  const csrfError = verifyCsrf(req, auth.principal.userId);
  if (csrfError) return csrfError;

  const { id } = await params;
  const { data, error } = await parseBody(req, refundSchema);
  if (error) return error;

  const sale = await prisma.sale.findUnique({ where: { id }, include: { payments: true } });
  if (!sale) return fail("Venta no encontrada", 404);
  if (sale.payments.some((payment) => payment.provider === "STRIPE")) {
    return fail("Los reembolsos Stripe aún no están disponibles en esta API", 501);
  }
  if (sale.status !== "PAID" && sale.status !== "PARTIALLY_REFUNDED") {
    return fail("La venta no es reembolsable en su estado actual", 409);
  }

  const alreadyRefunded = await prisma.saleRefund.aggregate({
    where: { saleId: id },
    _sum: { amount: true },
  });
  const refundable = sale.total.minus(alreadyRefunded._sum.amount ?? 0);
  const amount = data.amount ? new Prisma.Decimal(data.amount) : refundable;
  if (amount.lessThanOrEqualTo(0) || amount.greaterThan(refundable)) {
    return fail("Monto de reembolso inválido", 422);
  }

  await prisma.$transaction(async (tx) => {
    await tx.saleRefund.create({
      data: {
        saleId: id,
        amount,
        reason: data.reason,
        createdById: auth.principal.userId,
      },
    });
    // Reembolsar el pago confirmado más reciente
    const payment = sale.payments.find((p) => p.status === PaymentStatus.CONFIRMED);
    if (payment) {
      await tx.payment.update({
        where: { id: payment.id },
        data: { status: PaymentStatus.REFUNDED },
      });
    }
    const newStatus =
      amount.equals(refundable) ? SaleStatus.REFUNDED : SaleStatus.PARTIALLY_REFUNDED;
    await tx.sale.update({ where: { id }, data: { status: newStatus } });

    if (data.restoreStock) {
      const items = await tx.saleItem.findMany({ where: { saleId: id } });
      for (const item of items) {
        if (!item.productId) continue;
        const inv = await tx.inventory.findUnique({ where: { productId: item.productId } });
        if (!inv) continue;
        await tx.inventory.update({
          where: { id: inv.id },
          data: { quantity: { increment: item.quantity } },
        });
        await tx.inventoryMovement.create({
          data: {
            inventoryId: inv.id,
            type: "ENTRY",
            quantity: item.quantity,
            reason: `Reembolso venta ${sale.number}`,
            saleId: id,
          },
        });
      }
    }
  });

  await audit({
    actorId: auth.principal.userId,
    marketId: sale.marketId,
    action: "sale.refund",
    entityType: "Sale",
    entityId: id,
    metadata: { amount: amount.toString(), reason: data.reason },
  });
  return ok({ refunded: amount.toString() });
}
