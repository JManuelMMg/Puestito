import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, fail, getPrincipalFromRequest } from "@/lib/api";
import { guestTokenFrom } from "@/lib/store/shared";
import { PeyError } from "@/modules/payments/pey/client";
import { createOrderQr, latestOrderQr, serializeOrderQr } from "@/lib/store/order-codi";

export const dynamic = "force-dynamic";

/**
 * POST /api/v1/store/orders/[id]/pay — QR CoDi nuevo para un pedido sin pagar.
 * Si todavía hay uno vigente, se regresa ese (no se generan QRs de más).
 * El monto sale siempre del pedido guardado en servidor, nunca del cliente.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const principal = await getPrincipalFromRequest(req);
  const guestToken = guestTokenFrom(req);
  if (!principal && !guestToken) return fail("No autenticado", 401);

  const order = await prisma.marketplaceOrder.findUnique({ where: { id } });
  if (!order) return fail("Pedido no encontrado", 404);
  const owns =
    (!!principal && order.customerUserId === principal.userId) ||
    (!!guestToken && !!order.guestToken && order.guestToken === guestToken);
  if (!owns) return fail("Pedido no encontrado", 404);

  if (order.paymentMethod !== "CODI") return fail("Este pedido se paga en el puesto", 422);
  if (order.paymentStatus === "PAID") return fail("Este pedido ya está pagado", 409);
  if (order.status === "CANCELLED" || order.status === "REJECTED") {
    return fail("Este pedido ya no está activo", 422);
  }

  const current = await latestOrderQr(order.id);
  if (current) {
    const s = serializeOrderQr(current, Number(order.total));
    // Vigente con al menos un minuto de margen: se reutiliza.
    if (!s.expired && (!s.expiresAt || new Date(s.expiresAt).getTime() - Date.now() > 60_000)) {
      return ok({ codi: s });
    }
    // Freno contra generar QRs en ráfaga.
    if (Date.now() - current.createdAt.getTime() < 30_000) {
      return fail("Espera unos segundos para generar otro QR", 429);
    }
  }

  try {
    const qr = await createOrderQr(order, principal?.userId);
    return ok({ codi: serializeOrderQr(qr, Number(order.total)) });
  } catch (e) {
    if (e instanceof PeyError && e.type === "NOT_CONFIGURED") return fail("Pagos CoDi no disponibles por ahora", 503);
    console.error("[store-pay] no se pudo generar el QR", e instanceof Error ? e.message : e);
    return fail("No se pudo generar el QR. Intenta de nuevo o paga en el puesto.", 502);
  }
}
