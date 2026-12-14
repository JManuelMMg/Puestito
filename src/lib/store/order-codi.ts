import { prisma } from "@/lib/prisma";
import { createStallQr } from "@/modules/payments/pey/qr";
import { CODI_QR_TTL_SECONDS } from "@/lib/codi-ttl";
import { reconcileQr } from "@/modules/payments/pey/reconcile";

/** Lo que el comprador necesita para pagar un pedido con CoDi. */
export type OrderCodi = {
  qrId: string;
  qrString: string | null;
  amount: number;
  /** ISO; null si el QR no vence. */
  expiresAt: string | null;
  expired: boolean;
};

type QrRow = {
  id: string;
  qrString: string | null;
  amount: unknown;
  expiration: number;
  createdAt: Date;
  status: string;
};

export function serializeOrderQr(qr: QrRow, fallbackAmount: number): OrderCodi {
  const expiresAt = qr.expiration > 0 ? new Date(qr.createdAt.getTime() + qr.expiration * 1000) : null;
  return {
    qrId: qr.id,
    qrString: qr.qrString,
    amount: qr.amount != null ? Number(qr.amount) : fallbackAmount,
    expiresAt: expiresAt?.toISOString() ?? null,
    expired: qr.status === "EXPIRED" || (expiresAt !== null && expiresAt.getTime() < Date.now()),
  };
}

export async function latestOrderQr(orderId: string) {
  return prisma.peyQr.findFirst({
    where: { marketplaceOrderId: orderId },
    orderBy: { createdAt: "desc" },
  });
}

/** Última consulta directa a PEY por QR (por instancia): como mucho una cada 15 s. */
const lastCheck = new Map<string, number>();

/**
 * Respaldo del webhook: si el pedido sigue sin pagar, se le pregunta a PEY (servidor a servidor).
 * Nunca lanza; devuelve true si el pago quedó confirmado.
 */
export async function reconcileOrderQr(qrId: string, createdAt: Date): Promise<boolean> {
  const now = Date.now();
  if (now - createdAt.getTime() < 15_000) return false; // primero se le da tiempo al webhook
  if (now - (lastCheck.get(qrId) ?? 0) < 15_000) return false;
  lastCheck.set(qrId, now);
  if (lastCheck.size > 500) {
    const oldest = lastCheck.keys().next().value;
    if (oldest) lastCheck.delete(oldest);
  }
  return (await reconcileQr(qrId).catch(() => "pending")) === "paid";
}

/** Genera un QR nuevo para un pedido (el anterior venció o falló PEY al hacer el pedido). */
export async function createOrderQr(order: { id: string; number: string; stallId: string; total: unknown }, userId?: string) {
  const qr = await createStallQr({
    stallId: order.stallId,
    marketplaceOrderId: order.id,
    amount: Number(order.total),
    concept: `PEDIDO ${order.number}`.slice(0, 40),
    numRef: String(Math.floor(Math.random() * 9_000_000) + 1_000_000).slice(0, 7),
    expiration: CODI_QR_TTL_SECONDS,
    generatedById: userId,
  });
  await prisma.marketplaceOrder.update({
    where: { id: order.id },
    data: { paymentRef: qr.id, paymentStatus: "PENDING" },
  });
  return qr;
}
