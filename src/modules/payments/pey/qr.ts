import { prisma } from "@/lib/prisma";
import { PeyClient, PeyError, PeyQrCreateInput } from "./client";
import { CODI_QR_TTL_SECONDS } from "@/lib/codi-ttl";

/** El QR fijo del puesto no caduca (va impreso); todo QR de cobro con monto vive 6 minutos. */
function qrTtl(input: { isPermanent?: boolean }) {
  return input.isPermanent ? 0 : CODI_QR_TTL_SECONDS;
}

/**
 * Genera QRs CoDi y los persiste en `pey_qrs`.
 * - QR dinámico: amount>0, ligado a una venta (saleId).
 * - QR permanente de puesto: amount=0, isPermanent=true; cada pago genera
 *   su propia transacción comercial (nunca asociar a una sola venta).
 */

export function validateQrInput(input: PeyQrCreateInput) {
  if (input.amount < 0) throw new PeyError("amount debe ser >= 0", 400);
  if (input.concept && input.concept.length > 40) {
    throw new PeyError("concept no puede exceder 40 caracteres", 400);
  }
  if (input.expiration !== undefined && input.expiration !== 0 && input.expiration < 360) {
    throw new PeyError("expiration debe ser 0 o >= 360 segundos", 400);
  }
  if (input.numRef && !/^[0-9]{1,7}$/.test(input.numRef)) {
    throw new PeyError("numRef debe tener 1-7 dígitos", 400);
  }
}

export async function createStallQr(input: {
  stallId: string;
  saleId?: string;
  marketplaceOrderId?: string;
  amount: number;
  concept: string;
  numRef: string;
  expiration?: number;
  isPermanent?: boolean;
  generatedById?: string;
}) {
  const stall = await prisma.stall.findUniqueOrThrow({
    where: { id: input.stallId },
    include: {
      merchant: {
        include: {
          bankAccounts: {
            where: { codiStatus: "ACTIVE", isDefault: true },
            take: 1,
          },
        },
      },
    },
  });

  const bankAccountId = stall.merchant?.bankAccounts[0]?.peyAccountId ?? undefined;

  const qrInput: PeyQrCreateInput = {
    amount: input.amount,
    concept: input.concept.slice(0, 40),
    expiration: qrTtl(input),
    numRef: input.numRef,
    generateImage: false, // el cliente genera la imagen desde qrString
    bankAccountId,
    metadata: {
      marketId: stall.marketId,
      stallId: stall.id,
      saleId: input.saleId ?? "",
      permanent: input.isPermanent ? "true" : "false",
    },
  };
  validateQrInput(qrInput);

  const created = await PeyClient.createQr(qrInput);

  return prisma.peyQr.create({
    data: {
      stallId: stall.id,
      saleId: input.saleId,
      marketplaceOrderId: input.marketplaceOrderId,
      codiQrId: created.id,
      qrString: created.qrString,
      numRef: input.numRef,
      amount: input.amount,
      concept: input.concept.slice(0, 40),
      expiration: qrTtl(input),
      isPermanent: input.isPermanent ?? false,
      status: "ACTIVE",
      generatedById: input.generatedById,
    },
  });
}

/** QR permanente de puesto (monto abierto). Se reutiliza si ya existe uno activo. */
export async function getOrCreatePermanentQr(stallId: string, generatedById?: string) {
  const existing = await prisma.peyQr.findFirst({
    where: { stallId, isPermanent: true, status: "ACTIVE", saleId: null },
    orderBy: { createdAt: "desc" },
  });
  if (existing) return existing;

  const stall = await prisma.stall.findUniqueOrThrow({ where: { id: stallId } });
  return createStallQr({
    stallId,
    amount: 0,
    concept: `PUESTO ${stall.number}`.slice(0, 40),
    numRef: String(Math.floor(Math.random() * 9_000_000) + 1_000_000).slice(0, 7),
    expiration: 0,
    isPermanent: true,
    generatedById,
  });
}
