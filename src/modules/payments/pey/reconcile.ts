import { prisma } from "@/lib/prisma";
import { BankAccountStatus, PaymentStatus, SaleStatus } from "@prisma/client";
import { PeyClient } from "./client";
import { syncBankAccountStatus } from "./bank-account";
import { confirmPayment } from "../service";

/**
 * Conciliación con PEY: respaldo para cuando el webhook no llega (red, firewall, caída).
 *
 * La fuente de verdad sigue siendo PEY: aquí no se confía en nada que mande el teléfono,
 * se le pregunta directo a la API de PEY con nuestra API key (servidor a servidor, HTTPS)
 * si el QR ya recibió un pago. Si sí, se confirma por el mismo camino transaccional e
 * idempotente que usa el webhook (`confirmPayment`).
 */

export type ReconcileResult = "paid" | "pending" | "skipped";

/** Revisa un QR de cobro puntual. Nunca lanza: un fallo de PEY solo deja el cobro como estaba. */
export async function reconcileQr(qrRecordId: string): Promise<ReconcileResult> {
  if (!process.env.PEY_API_KEY) return "skipped";
  const qr = await prisma.peyQr.findUnique({
    where: { id: qrRecordId },
    include: {
      sale: { select: { id: true, status: true } },
      marketplaceOrder: { select: { id: true, paymentStatus: true } },
    },
  });
  // Los QR permanentes (monto abierto) reciben muchos pagos: esos solo los concilia el webhook.
  if (!qr?.codiQrId || qr.isPermanent) return "skipped";
  if (qr.sale && qr.sale.status !== SaleStatus.PENDING_PAYMENT) return "skipped";
  if (qr.marketplaceOrder && qr.marketplaceOrder.paymentStatus === "PAID") return "skipped";
  if (!qr.sale && !qr.marketplaceOrder) return "skipped";

  let paid;
  try {
    const page = await PeyClient.listQrTransactions(qr.codiQrId);
    paid = page.items.find((t) => t.status === "PAID");
  } catch (e) {
    console.warn("[pey-reconcile] no se pudo consultar el QR", qr.id, e instanceof Error ? e.message : e);
    return "pending";
  }
  if (!paid) return "pending";

  // Doble candado contra cobrar dos veces: si la venta/pedido ya tiene un pago confirmado
  // (p. ej. llegó el webhook con otro identificador), no se registra otro.
  const already = await prisma.payment.findFirst({
    where: {
      provider: "PEY",
      status: PaymentStatus.CONFIRMED,
      OR: [{ externalId: paid.id }, ...(qr.saleId ? [{ saleId: qr.saleId }] : [])],
    },
    select: { id: true },
  });
  if (already) return "skipped";

  // El monto pagado tiene que cubrir el del QR; si no, se deja para revisión manual.
  if (qr.amount && paid.amount + 0.005 < Number(qr.amount)) {
    console.warn("[pey-reconcile] monto pagado menor al del QR", qr.id);
    return "pending";
  }

  await confirmPayment({
    externalId: paid.id,
    amount: paid.amount,
    paidAt: paid.datePaid ? new Date(paid.datePaid * 1000) : undefined,
    providerRef: qr.numRef ?? qr.codiQrId,
    metadata: { ...(paid.metadata ?? {}), source: "reconcile", saleId: qr.saleId ?? undefined, stallId: qr.stallId },
    codiQrRecordId: qr.id,
  });
  return "paid";
}

/**
 * Barrido periódico (cron): cobros con QR que siguen pendientes y cuentas CLABE en validación.
 * `bank.account.updated` solo avisa cuando la cuenta queda ACTIVA; si Banxico la rechaza (ERROR)
 * no llega webhook, así que sin este barrido el puesto se quedaría "en validación" para siempre.
 */
export async function reconcilePending(opts: { maxQrs?: number; maxAccounts?: number } = {}) {
  const now = Date.now();
  const qrs = await prisma.peyQr.findMany({
    where: {
      isPermanent: false,
      codiQrId: { not: null },
      createdAt: { gte: new Date(now - 24 * 3600_000), lte: new Date(now - 60_000) },
      OR: [
        { sale: { status: SaleStatus.PENDING_PAYMENT } },
        { marketplaceOrder: { paymentStatus: { in: ["PENDING", "UNPAID"] } } },
      ],
    },
    select: { id: true },
    orderBy: { createdAt: "desc" },
    take: opts.maxQrs ?? 50,
  });
  const result = { qrsChecked: qrs.length, qrsPaid: 0, accountsChecked: 0, accountsChanged: 0 };
  for (const q of qrs) {
    if ((await reconcileQr(q.id).catch(() => "pending")) === "paid") result.qrsPaid++;
  }

  const accounts = await prisma.merchantBankAccount.findMany({
    where: { codiStatus: { in: [BankAccountStatus.PENDING, BankAccountStatus.PROCESSING] }, peyAccountId: { not: null } },
    select: { peyAccountId: true, codiStatus: true },
    take: opts.maxAccounts ?? 50,
  });
  for (const a of accounts) {
    if (!a.peyAccountId) continue;
    result.accountsChecked++;
    const updated = await syncBankAccountStatus(a.peyAccountId).catch(() => null);
    if (updated && updated.codiStatus !== a.codiStatus) result.accountsChanged++;
  }
  return result;
}
