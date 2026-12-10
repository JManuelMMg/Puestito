import { Prisma } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { prisma } from "@/lib/prisma";
import { getStripeClient, getStripeWebhookSecret } from "@/modules/payments/stripe/client";
import { processStripeEvent } from "@/modules/payments/stripe/webhook";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const signature = req.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json({ ok: false, error: "Falta stripe-signature" }, { status: 400 });
  }

  let stripe: Stripe;
  let webhookSecret: string;
  try {
    stripe = getStripeClient();
    webhookSecret = getStripeWebhookSecret();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Webhook de Stripe no configurado" },
      { status: 500 },
    );
  }

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch {
    return NextResponse.json(
      { ok: false, error: "Firma de Stripe inválida" },
      { status: 400 },
    );
  }

  const payload = JSON.parse(rawBody) as Prisma.InputJsonValue;
  try {
    await prisma.webhookDelivery.create({
      data: {
        provider: "stripe",
        eventType: event.type,
        externalId: event.id,
        payload,
        signatureOk: true,
        status: "PROCESSING",
      },
    });
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") {
      throw error;
    }
    const existing = await prisma.webhookDelivery.findUnique({
      where: { provider_externalId: { provider: "stripe", externalId: event.id } },
    });
    if (!existing) throw error;
    if (existing.status === "DONE") {
      return NextResponse.json({ ok: true, duplicate: true });
    }
    await prisma.webhookDelivery.update({
      where: { id: existing.id },
      data: { attempts: { increment: 1 }, status: "PROCESSING" },
    });
  }

  try {
    await processStripeEvent(event);
    await prisma.webhookDelivery.updateMany({
      where: { provider: "stripe", externalId: event.id },
      data: { status: "DONE", processedAt: new Date() },
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Error procesando evento Stripe";
    await prisma.webhookDelivery.updateMany({
      where: { provider: "stripe", externalId: event.id },
      data: { status: "FAILED", lastError: message, attempts: { increment: 1 } },
    });
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
