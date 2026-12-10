import { PaymentStatus, Prisma, SaleStatus } from "@prisma/client";
import Stripe from "stripe";
import { prisma } from "@/lib/prisma";
import { deductStock } from "@/modules/sales/service";
import { toStripeMinorUnits } from "./money";

export async function processStripeEvent(event: Stripe.Event) {
  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded":
      await confirmCheckoutSession(
        event.data.object as Stripe.Checkout.Session,
        event.id,
        event.type,
      );
      return;
    case "checkout.session.async_payment_failed":
      await markCheckoutSession(
        event.data.object as Stripe.Checkout.Session,
        event.id,
        event.type,
        PaymentStatus.FAILED,
      );
      return;
    case "checkout.session.expired":
      await markCheckoutSession(
        event.data.object as Stripe.Checkout.Session,
        event.id,
        event.type,
        PaymentStatus.EXPIRED,
      );
      return;
  }
}

async function confirmCheckoutSession(
  session: Stripe.Checkout.Session,
  eventId: string,
  eventType: string,
) {
  if (session.payment_status !== "paid") return;
  const paymentId = session.metadata?.paymentId;
  const saleId = session.metadata?.saleId;
  const paymentIntentId =
    typeof session.payment_intent === "string"
      ? session.payment_intent
      : session.payment_intent?.id;

  if (!paymentId || !saleId || !paymentIntentId || session.amount_total === null) {
    throw new Error("Checkout Session incompleta para confirmar el pago");
  }

  await prisma.$transaction(async (tx) => {
    const payment = await tx.payment.findUnique({
      where: { id: paymentId },
      include: { sale: true },
    });
    if (
      !payment ||
      payment.provider !== "STRIPE" ||
      payment.method !== "CARD" ||
      payment.saleId !== saleId ||
      payment.providerRef !== session.id ||
      !payment.sale
    ) {
      throw new Error("Checkout Session no coincide con un pago pendiente de Puestito");
    }

    if (payment.status === PaymentStatus.CONFIRMED) return;
    if (
      session.amount_total !== toStripeMinorUnits(payment.amount) ||
      session.currency?.toLowerCase() !== payment.currency.toLowerCase()
    ) {
      throw new Error("El importe o moneda de Stripe no coincide con la venta");
    }

    const updatedPayment = await tx.payment.updateMany({
      where: {
        id: payment.id,
        provider: "STRIPE",
        providerRef: session.id,
        status: { in: [PaymentStatus.PENDING, PaymentStatus.FAILED, PaymentStatus.EXPIRED] },
      },
      data: {
        status: PaymentStatus.CONFIRMED,
        externalId: paymentIntentId,
        paidAt: new Date(),
      },
    });
    if (updatedPayment.count !== 1) {
      throw new Error("El pago ya cambió y no se puede confirmar con este evento");
    }

    const updatedSale = await tx.sale.updateMany({
      where: { id: saleId, status: SaleStatus.PENDING_PAYMENT },
      data: { status: SaleStatus.PAID },
    });
    if (updatedSale.count !== 1) {
      throw new Error("La venta ya cambió y no se puede liquidar con este pago");
    }

    await deductStock(tx, saleId);
    await tx.paymentEvent.create({
      data: {
        paymentId: payment.id,
        type: eventType,
        payload: {
          eventId,
          checkoutSessionId: session.id,
          paymentIntentId,
          amountTotal: session.amount_total,
          currency: session.currency,
        } as Prisma.InputJsonValue,
      },
    });
  });
}

async function markCheckoutSession(
  session: Stripe.Checkout.Session,
  eventId: string,
  eventType: string,
  status: "FAILED" | "EXPIRED",
) {
  const paymentId = session.metadata?.paymentId;
  if (!paymentId) return;

  await prisma.$transaction(async (tx) => {
    const payment = await tx.payment.findUnique({ where: { id: paymentId } });
    if (
      !payment ||
      payment.provider !== "STRIPE" ||
      payment.providerRef !== session.id ||
      payment.status !== PaymentStatus.PENDING
    ) {
      return;
    }

    const updated = await tx.payment.updateMany({
      where: {
        id: payment.id,
        provider: "STRIPE",
        providerRef: session.id,
        status: PaymentStatus.PENDING,
      },
      data: { status },
    });
    if (updated.count !== 1) return;
    await tx.paymentEvent.create({
      data: {
        paymentId: payment.id,
        type: eventType,
        payload: { eventId, checkoutSessionId: session.id, status },
      },
    });
  });
}
