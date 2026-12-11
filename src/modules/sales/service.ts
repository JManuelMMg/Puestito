import { prisma } from "@/lib/prisma";
import { Prisma, SaleStatus, PaymentStatus } from "@prisma/client";
import { beginIdempotent, completeIdempotent } from "@/lib/idempotency";

export interface SaleItemInput {
  productId?: string;
  name: string;
  quantity: number;
  unitPrice: number;
  discount?: number;
  notes?: string;
}

export interface CreateSaleInput {
  stallId: string;
  merchantId?: string;
  items: SaleItemInput[];
  discountTotal?: number;
  notes?: string;
  customerId?: string;
  paymentMethod: "CASH" | "CODI" | "MIXED" | "CARD";
  cashAmount?: number;
  codiAmount?: number;
  isDemo?: boolean;
  idempotencyKey?: string;
}

/**
 * Crea una venta POS. Reglas:
 * - Efectivo: la venta queda PAID de inmediato y se registra movimiento de caja.
 * - CoDi/tarjeta: la venta queda PENDING_PAYMENT hasta confirmación del proveedor.
 * - Nunca se marca PAID por generar el QR.
 */
export async function createSale(input: CreateSaleInput, actorId?: string) {
  const idemKey =
    input.idempotencyKey ??
    `sale:${input.stallId}:${Date.now()}:${Math.random().toString(36).slice(2)}`;
  const { duplicate, response } = await beginIdempotent(idemKey, "sale.create");
  if (duplicate) return response as { saleId: string; status: string };

  if (!input.items.length) throw new Error("La venta no tiene productos");

  const stall = await prisma.stall.findUniqueOrThrow({
    where: { id: input.stallId },
  });

  if (input.customerId) {
    const customer = await prisma.customer.findUnique({ where: { id: input.customerId } });
    if (!customer || customer.stallId !== stall.id) {
      throw new Error("Cliente no válido para este puesto");
    }
  }

  // Snapshot de precios desde catálogo cuando hay productId
  const productIds = input.items.map((i) => i.productId).filter(Boolean) as string[];
  const products = productIds.length
    ? await prisma.product.findMany({
        where: { id: { in: productIds }, stallId: stall.id, status: "ACTIVE" },
      })
    : [];
  const priceMap = new Map(products.map((p) => [p.id, p]));

  const items = input.items.map((item) => {
    const catalog = item.productId ? priceMap.get(item.productId) : undefined;
    // Precio efectivo: promoPrice cuando es menor (misma regla que pedidos).
    const catalogPrice = catalog
      ? catalog.promoPrice != null && catalog.promoPrice.lessThan(catalog.price)
        ? catalog.promoPrice
        : catalog.price
      : null;
    const unitPrice = catalogPrice != null ? Number(catalogPrice) : item.unitPrice;
    // Venta por peso: cantidad a 3 decimales e importe redondeado a centavos.
    const qty = new Prisma.Decimal(item.quantity).toDecimalPlaces(3, Prisma.Decimal.ROUND_HALF_UP);
    if (qty.lessThanOrEqualTo(0)) throw new Error("Cantidad inválida");
    const discount = new Prisma.Decimal(item.discount ?? 0);
    const total = qty
      .times(unitPrice)
      .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP)
      .minus(discount);
    if (total.lessThan(0)) throw new Error("Descuento mayor al importe del producto");
    return {
      productId: item.productId ?? null,
      name: catalog?.name ?? item.name,
      quantity: qty,
      unitPrice: new Prisma.Decimal(unitPrice),
      discount,
      total,
      notes: item.notes,
    };
  });

  const subtotal = items.reduce(
    (acc, i) => acc.plus(i.total),
    new Prisma.Decimal(0),
  );
  const discountTotal = new Prisma.Decimal(input.discountTotal ?? 0);
  const total = subtotal.minus(discountTotal);
  if (total.lessThan(0)) throw new Error("Descuento total mayor al subtotal");
  if (input.paymentMethod === "CARD" && total.lessThanOrEqualTo(0)) {
    throw new Error("El total debe ser mayor a cero para cobrar con tarjeta");
  }
  if (input.paymentMethod === "CARD" && input.isDemo) {
    throw new Error("Los pagos con tarjeta no se pueden registrar como demo");
  }

  const saleStatus =
    input.paymentMethod === "CASH"
      ? SaleStatus.PAID
      : input.paymentMethod === "MIXED" && (input.cashAmount ?? 0) >= Number(total)
        ? SaleStatus.PAID
        : SaleStatus.PENDING_PAYMENT;

  const sale = await prisma.$transaction(async (tx) => {
    const count = await tx.sale.count({ where: { stallId: stall.id } });
    const number = `V-${String(count + 1).padStart(6, "0")}`;

    const created = await tx.sale.create({
      data: {
        marketId: stall.marketId,
        stallId: stall.id,
        merchantId: input.merchantId ?? null,
        customerId: input.customerId ?? null,
        number,
        status: saleStatus,
        subtotal,
        discountTotal,
        total,
        notes: input.notes,
        isDemo: input.isDemo ?? false,
        idempotencyKey: idemKey,
        items: { create: items },
      },
      include: { items: true },
    });

    // Pagos
    if (input.paymentMethod === "CASH") {
      await tx.payment.create({
        data: {
          saleId: created.id,
          stallId: stall.id,
          method: "CASH",
          provider: "MANUAL",
          status: PaymentStatus.CONFIRMED,
          amount: total,
          paidAt: new Date(),
          isDemo: input.isDemo ?? false,
        },
      });
    } else if (input.paymentMethod === "CODI") {
      await tx.payment.create({
        data: {
          saleId: created.id,
          stallId: stall.id,
          method: "CODI",
          provider: "PEY",
          status: PaymentStatus.PENDING,
          amount: total,
          isDemo: input.isDemo ?? false,
        },
      });
    } else if (input.paymentMethod === "CARD") {
      await tx.payment.create({
        data: {
          saleId: created.id,
          stallId: stall.id,
          method: "CARD",
          provider: "STRIPE",
          status: PaymentStatus.PENDING,
          amount: total,
          isDemo: input.isDemo ?? false,
        },
      });
    } else {
      // MIXED: efectivo + CoDi
      const cash = new Prisma.Decimal(input.cashAmount ?? 0);
      const codi = total.minus(cash);
      if (cash.greaterThan(0)) {
        await tx.payment.create({
          data: {
            saleId: created.id,
            stallId: stall.id,
            method: "CASH",
            provider: "MANUAL",
            status: PaymentStatus.CONFIRMED,
            amount: cash,
            paidAt: new Date(),
            isDemo: input.isDemo ?? false,
          },
        });
      }
      if (codi.greaterThan(0)) {
        await tx.payment.create({
          data: {
            saleId: created.id,
            stallId: stall.id,
            method: "CODI",
            provider: "PEY",
            status: PaymentStatus.PENDING,
            amount: codi,
            isDemo: input.isDemo ?? false,
          },
        });
      }
    }

    // Movimiento de caja si hay componente en efectivo y sesión abierta
    const cashPart =
      input.paymentMethod === "CASH"
        ? total
        : input.paymentMethod === "MIXED"
          ? new Prisma.Decimal(input.cashAmount ?? 0)
          : new Prisma.Decimal(0);
    if (cashPart.greaterThan(0)) {
      const session = await tx.cashSession.findFirst({
        where: { stallId: stall.id, status: "OPEN" },
        orderBy: { openedAt: "desc" },
      });
      if (session) {
        await tx.cashMovement.create({
          data: {
            cashSessionId: session.id,
            saleId: created.id,
            type: "SALE",
            amount: cashPart,
            method: "CASH",
            description: `Venta ${created.number} (efectivo)`,
            createdById: actorId,
          },
        });
      }
    }

    // Descuento de inventario solo cuando la venta queda liquidada en efectivo.
    // Para CoDi se descuenta al confirmar el pago (evita vender sin cobrar).
    if (saleStatus === SaleStatus.PAID) {
      await deductStock(tx, created.id);
    }

    return created;
  });

  const result = {
    saleId: sale.id,
    number: sale.number,
    status: sale.status,
    total: sale.total.toString(),
  };
  await completeIdempotent(idemKey, result);
  return result;
}

export async function deductStock(
  tx: Prisma.TransactionClient,
  saleId: string,
) {
  const items = await tx.saleItem.findMany({ where: { saleId } });
  for (const item of items) {
    if (!item.productId) continue;
    const inventory = await tx.inventory.findUnique({
      where: { productId: item.productId },
    });
    if (!inventory) continue;
    await tx.inventory.update({
      where: { id: inventory.id },
      data: { quantity: { decrement: item.quantity } },
    });
    await tx.inventoryMovement.create({
      data: {
        inventoryId: inventory.id,
        type: "SALE",
        quantity: item.quantity.neg(),
        reason: `Venta ${saleId}`,
        saleId,
      },
    });
  }
}
