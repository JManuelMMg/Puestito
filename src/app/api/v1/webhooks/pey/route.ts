import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyPeySignature } from "@/modules/payments/pey/signature";
import { peyWebhookPayloadSchema, PAYMENT_RECEIVED_TYPES, BANK_ACCOUNT_TYPES } from "@/modules/payments/pey/types";
import { confirmPayment } from "@/modules/payments/service";
import { syncBankAccountStatus } from "@/modules/payments/pey/bank-account";

export const dynamic = "force-dynamic";

/**
 * POST /api/v1/webhooks/pey
 * - Verifica firma Standard Webhooks sobre el cuerpo CRUDO.
 * - Persiste el evento ANTES de procesar (webhook_deliveries, idempotente por transactionId).
 * - Responde rápido; errores internos se reintentan por PEY.
 */
export async function POST(req: NextRequest) {
  const rawBody = await req.text();

  const sig = verifyPeySignature({ body: rawBody, headers: req.headers });

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ ok: false, error: "JSON inválido" }, { status: 400 });
  }

  const parsed = peyWebhookPayloadSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "Payload inválido" }, { status: 400 });
  }
  const event = parsed.data;

  // Modo DEMO: solo en desarrollo, sin secreto configurado Y con header explícito.
  // En producción nunca: si alguien olvida PEY_WEBHOOK_SECRET, un webhook sin firma
  // podría marcar ventas como pagadas. Ahí se rechaza todo hasta configurar el secreto.
  const isDemo =
    !sig.ok &&
    process.env.NODE_ENV !== "production" &&
    !process.env.PEY_WEBHOOK_SECRET &&
    req.headers.get("x-puestito-demo") === "true";

  if (!sig.ok && !isDemo) {
    return NextResponse.json(
      { ok: false, error: `Firma inválida: ${sig.reason}` },
      { status: 401 },
    );
  }

  // Persistir antes de procesar. Idempotente por (provider, externalId=transactionId).
  // Pagos: por transactionId (un mismo pago puede llegar varias veces). Otros eventos
  // (p. ej. bank.account.updated no trae transactionId): por el webhook-id de Standard Webhooks,
  // que PEY repite en cada reintento de la misma entrega.
  const externalId = event.transactionId ?? req.headers.get("webhook-id") ?? `no-tx-${Date.now()}`;
  try {
    await prisma.webhookDelivery.create({
      data: {
        provider: "pey",
        eventType: event.type,
        externalId,
        payload: payload as object,
        signatureOk: sig.ok,
        status: "PROCESSING",
      },
    });
  } catch (createError) {
    // Ya existe → posible reintento de PEY; verificar si ya se procesó
    const existing = await prisma.webhookDelivery.findUnique({
      where: { provider_externalId: { provider: "pey", externalId } },
    });
    if (!existing) {
      // No era un duplicado: falló la base de datos. 500 para que PEY reintente.
      console.error("[pey-webhook] no se pudo guardar la entrega", createError);
      return NextResponse.json({ ok: false, error: "No se pudo registrar el evento" }, { status: 500 });
    }
    if (existing.status === "DONE") {
      return NextResponse.json({ ok: true, duplicate: true });
    }
    await prisma.webhookDelivery.update({
      where: { id: existing.id },
      data: { attempts: { increment: 1 } },
    });
  }

  try {
    if (PAYMENT_RECEIVED_TYPES.has(event.type)) {
      if (!event.transactionId || event.amount === undefined) {
        throw new Error("Evento de pago sin transactionId/amount");
      }
      // Resolver codiQrId → pey_qrs.id
      const qrRecord = event.codiQrId
        ? await prisma.peyQr.findFirst({ where: { codiQrId: event.codiQrId } })
        : null;

      // PEY puede mandar nuestra metadata plana o anidada en `externalMetadata`.
      // Antes se sobrescribía la plana con undefined y el pago quedaba "sin stallId".
      const meta = (event.metadata ?? {}) as Record<string, unknown> & {
        externalMetadata?: Record<string, unknown>;
      };
      const pick = (k: string) => {
        const v = meta.externalMetadata?.[k] ?? meta[k];
        return typeof v === "string" && v ? v : undefined;
      };
      await confirmPayment({
        externalId: event.transactionId,
        amount: event.amount,
        paidAt: event.datePaid ? new Date(event.datePaid * 1000) : undefined,
        providerRef: event.numRef,
        metadata: {
          ...meta,
          saleId: pick("saleId"),
          stallId: pick("stallId"),
          marketId: pick("marketId"),
        },
        codiQrRecordId: qrRecord?.id,
      });
    } else if (BANK_ACCOUNT_TYPES.has(event.type)) {
      const bankAccountId =
        (event as { bankAccountId?: string }).bankAccountId ??
        (event.metadata as { bankAccountId?: string } | undefined)?.bankAccountId;
      if (bankAccountId) await syncBankAccountStatus(bankAccountId);
    }
    // Otros eventos: persistidos, sin acción adicional.

    await prisma.webhookDelivery.updateMany({
      where: { provider: "pey", externalId },
      data: { status: "DONE", processedAt: new Date() },
    });

    return NextResponse.json({ ok: true });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    await prisma.webhookDelivery.updateMany({
      where: { provider: "pey", externalId },
      data: { status: "FAILED", lastError: message, attempts: { increment: 1 } },
    });
    // 500 para que PEY reintente
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
