import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, fail } from "@/lib/api";
import { getPrincipalFromRequest } from "@/lib/api";
import { guestTokenFrom } from "@/lib/store/shared";

export const dynamic = "force-dynamic";

function serializeOrder(o: {
  id: string;
  number: string;
  status: string;
  paymentMethod: string | null;
  paymentStatus: string;
  subtotal: unknown;
  discount: unknown;
  total: unknown;
  createdAt: Date;
  stall?: { number: string; name: string; market?: { name: string } | null } | null;
  market?: { name: string } | null;
  _count?: { items: number };
}) {
  return {
    id: o.id,
    number: o.number,
    status: o.status,
    paymentMethod: o.paymentMethod,
    paymentStatus: o.paymentStatus,
    subtotal: Number(o.subtotal),
    discount: Number(o.discount),
    total: Number(o.total),
    createdAt: o.createdAt,
    stall: o.stall ? { number: o.stall.number, name: o.stall.name, market: o.stall.market ?? o.market ?? null } : null,
    itemCount: o._count?.items ?? 0,
  };
}

/** GET /api/v1/store/orders — pedidos del comprador (sesión o guestToken). */
export async function GET(req: NextRequest) {
  const principal = await getPrincipalFromRequest(req);
  const guestToken = guestTokenFrom(req);
  if (!principal && !guestToken) return fail("No autenticado", 401);

  const where = principal
    ? { customerUserId: principal.userId }
    : { guestToken };

  const orders = await prisma.marketplaceOrder.findMany({
    where,
    include: {
      stall: { select: { number: true, name: true, market: { select: { name: true } } } },
      market: { select: { name: true } },
      _count: { select: { items: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  return ok({ orders: orders.map(serializeOrder) });
}
