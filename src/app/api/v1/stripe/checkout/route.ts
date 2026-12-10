import { PaymentStatus } from "@prisma/client";
import { NextRequest } from "next/server";
import { z } from "zod";
import { canAccessStall, fail, ok, parseBody, requirePermissionFromRequest } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { getStripeClient } from "@/modules/payments/stripe/client";
import { toStripeMinorUnits } from "@/modules/payments/stripe/money";
import { verifyCsrf } from "@/lib/security";

export const dynamic = "force-dynamic";

const bodySchema = z.object({ saleId: z.string().min(1) });

export async function POST(req: NextRequest) {
  const auth = await requirePermissionFromRequest(req, "payment:write");
  if ("response" in auth) return auth.response;

  const csrfError = verifyCsrf(req, auth.principal.userId);
  if (csrfError) return csrfError;

  const { data, error } = await parseBody(req, bodySchema);
  if (error) return error;

  const sale = await prisma.sale.findUnique({
    where: { id: data.saleId },
    include: { payments: { where: { provider: "STRIPE", method: "CARD" } } },
  });
  if (!sale) return fail("Venta no encontrada", 404);
  if (!canAccessStall(auth.principal, sale.stallId)) {
    return fail("Sin acceso a ese puesto", 403);
  }
  if (sale.status !== "PENDING_PAYMENT") {
    return fail("La venta ya no está pendiente de pago", 409);
  }

  const payment = sale.payments[0];
  if (!payment) return fail("No hay un pago con tarjeta asociado a la venta", 404);
  if (payment.status === PaymentStatus.CONFIRMED) {
    return fail("El pago ya fue confirmado", 409);
  }
  if (
    payment.status !== PaymentStatus.PENDING &&
    payment.status !== PaymentStatus.FAILED &&
    payment.status !== PaymentStatus.EXPIRED
  ) {
    return fail("El pago no se puede reintentar en su estado actual", 409);
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? process.env.NEXTAUTH_URL;
  if (!appUrl) return fail("NEXT_PUBLIC_APP_URL no está configurada", 500);

  let baseUrl: string;
  try {
    baseUrl = new URL(appUrl).origin;
  } catch {
    return fail("NEXT_PUBLIC_APP_URL no es una URL válida", 500);
  }

  try {
    const stripe = getStripeClient();
    if (payment.providerRef) {
      const previousSession = await stripe.checkout.sessions.retrieve(payment.providerRef);
      if (previousSession.status === "open" && previousSession.url) {
        return ok({ url: previousSession.url });
      }
      if (previousSession.status === "complete" && payment.status === PaymentStatus.PENDING) {
        return fail("El pago está en proceso de confirmación", 409);
      }
    }

    const amount = toStripeMinorUnits(payment.amount);
    if (payment.currency.toLowerCase() !== "mxn") {
      return fail("Stripe solo está configurado para cobros en MXN", 422);
    }

    const session = await stripe.checkout.sessions.create(
      {
        mode: "payment",
        client_reference_id: sale.id,
        line_items: [
          {
            price_data: {
              currency: "mxn",
              product_data: { name: `Venta ${sale.number}` },
              unit_amount: amount,
            },
            quantity: 1,
          },
        ],
        metadata: {
          saleId: sale.id,
          paymentId: payment.id,
          stallId: sale.stallId,
        },
        payment_intent_data: {
          metadata: {
            saleId: sale.id,
            paymentId: payment.id,
            stallId: sale.stallId,
          },
        },
        success_url: `${baseUrl}/puesto/cobrar?stripe_session={CHECKOUT_SESSION_ID}`,
        cancel_url: `${baseUrl}/puesto/cobrar?stripe_cancel=1&saleId=${encodeURIComponent(sale.id)}`,
      },
      { idempotencyKey: `stripe-checkout-${payment.id}-${payment.providerRef ?? "initial"}` },
    );

    if (!session.url) {
      throw new Error("Stripe no devolvió una URL de Checkout");
    }

    const updated = await prisma.payment.updateMany({
      where: {
        id: payment.id,
        provider: "STRIPE",
        providerRef: payment.providerRef,
        status: { in: [PaymentStatus.PENDING, PaymentStatus.FAILED, PaymentStatus.EXPIRED] },
      },
      data: {
        status: PaymentStatus.PENDING,
        providerRef: session.id,
      },
    });
    if (updated.count !== 1) {
      return fail("El pago cambió mientras se iniciaba Checkout; vuelve a consultar su estado", 409);
    }

    return ok({ url: session.url });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Error creando el Checkout de Stripe";
    return fail(message, 502);
  }
}
