import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, fail } from "@/lib/api";
import { getPrincipalFromRequest } from "@/lib/api";
import { guestTokenFrom } from "@/lib/store/shared";
import { latestOrderQr, reconcileOrderQr, serializeOrderQr, type OrderCodi } from "@/lib/store/order-codi";

export const dynamic = "force-dynamic";

async function findOwnOrder(req: NextRequest, id: string) {
  const principal = await getPrincipalFromRequest(req);
  const guestToken = guestTokenFrom(req);
  if (!principal && !guestToken) return { error: fail("No autenticado", 401) } as const;

  const order = await prisma.marketplaceOrder.findUnique({
    where: { id },
    include: {
      items: true,
      stall: { select: { id: true, number: true, name: true, market: { select: { id: true, name: true } } } },
      market: { select: { id: true, name: true } },
    },
  });
  if (!order) return { error: fail("Pedido no encontrado", 404) } as const;

  // Dueño por cuenta o por el token de invitado con el que se hizo (p. ej. pidió sin cuenta y luego inició sesión).
  const owns =
    (!!principal && order.customerUserId === principal.userId) ||
    (!!guestToken && !!order.guestToken && order.guestToken === guestToken);
  if (!owns) return { error: fail("Pedido no encontrado", 404) } as const;

  return { order } as const;
}

function serialize(o: NonNullable<Awaited<ReturnType<typeof findOwnOrder>>["order"]>) {
  return {
    id: o.id,
    number: o.number,
    status: o.status,
    paymentMethod: o.paymentMethod,
    paymentStatus: o.paymentStatus,
    paymentRef: o.paymentStatus === "PENDING" ? o.paymentRef : null,
    customerName: o.customerName,
    customerPhone: o.customerPhone,
    deliveryAddress: o.deliveryAddress,
    notes: o.notes,
    couponCode: o.couponCode,
    subtotal: Number(o.subtotal),
    discount: Number(o.discount),
    total: Number(o.total),
    createdAt: o.createdAt,
    updatedAt: o.updatedAt,
    readyBy: o.readyBy,
    readyAt: o.readyAt,
    stall: o.stall,
    market: o.market,
    items: o.items.map((i) => ({
      id: i.id,
      productId: i.productId,
      name: i.name,
      quantity: Number(i.quantity),
      unitPrice: Number(i.unitPrice),
      total: Number(i.total),
      notes: i.notes,
    })),
  };
}

/** GET /api/v1/store/orders/[id] — detalle del pedido del comprador. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const found = await findOwnOrder(req, id);
  if ("error" in found) return found.error;
  let order = found.order;

  // Pedido con CoDi sin pagar: se manda el QR vigente para pagar desde aquí.
  let codi: OrderCodi | null = null;
  const payable =
    order.paymentMethod === "CODI" &&
    order.paymentStatus !== "PAID" &&
    order.paymentStatus !== "REFUNDED" &&
    order.status !== "CANCELLED" &&
    order.status !== "REJECTED";
  if (payable) {
    const qr = await latestOrderQr(order.id);
    if (qr) {
      if (await reconcileOrderQr(qr.id, qr.createdAt)) {
        const refreshed = await findOwnOrder(req, id);
        if ("order" in refreshed && refreshed.order) order = refreshed.order;
      }
      if (order.paymentStatus !== "PAID") codi = serializeOrderQr(qr, Number(order.total));
    }
  }
  return ok({ order: serialize(order), codi, canPayWithCodi: payable && order.paymentStatus !== "PAID" });
}
