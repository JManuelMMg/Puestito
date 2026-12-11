import { NextRequest, NextResponse } from "next/server";
import { requirePrincipalFromRequest } from "@/lib/api";
import { verifyCsrf } from "@/lib/security";
import { guestTokenFrom } from "@/lib/store/shared";
import { prisma } from "@/lib/prisma";
import type { ChatContext } from "@/modules/chat/types";
import type { PuestitoPrincipal } from "@/lib/authz";

const ADMIN_ROLES = [
  "SUPER_ADMIN",
  "ORGANIZATION_ADMIN",
  "MARKET_ADMIN",
  "MARKET_SUPERVISOR",
  "ANALYST",
];

export interface ChatSession {
  context: ChatContext;
  principal: PuestitoPrincipal | null;
  stallIds: string[] | null;
  dataContext: string;
  userId: string | null;
  guestToken: string | null;
}

async function sellerStallIds(userId: string): Promise<string[]> {
  const [memberships, merchant] = await Promise.all([
    prisma.stallMember.findMany({
      where: { userId },
      select: { stallId: true },
    }),
    prisma.merchant.findUnique({
      where: { userId },
      select: { stallId: true },
    }),
  ]);
  const ids = new Set(memberships.map((m) => m.stallId));
  if (merchant) ids.add(merchant.stallId);
  return [...ids];
}

function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

async function sellerDataContext(stallIds: string[]): Promise<string> {
  const [sales, pending, low] = await Promise.all([
    prisma.sale.aggregate({
      where: {
        stallId: { in: stallIds },
        status: "PAID",
        createdAt: { gte: startOfToday() },
      },
      _sum: { total: true },
      _count: true,
    }),
    prisma.marketplaceOrder.count({
      where: { stallId: { in: stallIds }, status: "PENDING" },
    }),
    prisma.product.count({
      where: {
        stallId: { in: stallIds },
        status: "ACTIVE",
        trackStock: true,
        stockMin: { not: null },
      },
    }),
  ]);
  const fmt = (n: number) =>
    `$${n.toLocaleString("es-MX", { minimumFractionDigits: 2 })} MXN`;
  return [
    `Puestos del usuario: ${stallIds.length}`,
    `Ventas de hoy: ${fmt(Number(sales._sum.total ?? 0))} en ${sales._count} operaciones`,
    `Pedidos del marketplace pendientes: ${pending}`,
    `Productos con control de stock mínimo: ${low}`,
  ].join("\n");
}

async function adminDataContext(): Promise<string> {
  const today = startOfToday();
  const [markets, stalls, sales] = await Promise.all([
    prisma.market.count({ where: { status: "ACTIVE" } }),
    prisma.stall.count({ where: { status: "ACTIVE" } }),
    prisma.sale.aggregate({
      where: { status: "PAID", createdAt: { gte: today } },
      _sum: { total: true },
      _count: true,
    }),
  ]);
  const fmt = (n: number) =>
    `$${n.toLocaleString("es-MX", { minimumFractionDigits: 2 })} MXN`;
  return [
    `Mercados activos: ${markets}`,
    `Puestos activos: ${stalls}`,
    `Ventas de hoy: ${fmt(Number(sales._sum.total ?? 0))} en ${sales._count} operaciones`,
  ].join("\n");
}

async function storefrontDataContext(): Promise<string> {
  const [markets, top] = await Promise.all([
    prisma.market.findMany({
      where: { status: "ACTIVE" },
      select: { name: true },
      orderBy: { name: "asc" },
      take: 8,
    }),
    prisma.product.findMany({
      where: {
        status: "ACTIVE",
        stall: { status: "ACTIVE", market: { status: "ACTIVE" } },
      },
      select: { name: true, price: true, promoPrice: true },
      orderBy: { createdAt: "desc" },
      take: 8,
    }),
  ]);
  const fmt = (n: number) =>
    `$${n.toLocaleString("es-MX", { minimumFractionDigits: 2 })} MXN`;
  const topTxt = top
    .map((p) => `${p.name} (${fmt(Number(p.promoPrice ?? p.price))})`)
    .join(", ");
  return [
    `Mercados activos: ${markets.map((m) => m.name).join(", ") || "ninguno"}`,
    `Productos recientes: ${topTxt || "ninguno"}`,
  ].join("\n");
}

/**
 * Resuelve autenticación, autorización y contexto de datos para un mensaje
 * de chat. Devuelve ChatSession o una NextResponse de error.
 */
export async function resolveChatSession(
  req: NextRequest,
  context: ChatContext,
): Promise<ChatSession | Response> {
  const guestToken = guestTokenFrom(req);

  if (context === "storefront") {
    // Público: sesión opcional (comprador logueado) o invitado.
    const auth = await requirePrincipalFromRequest(req);
    const principal = "response" in auth ? null : auth.principal;
    return {
      context,
      principal,
      stallIds: null,
      dataContext: await storefrontDataContext().catch(() => ""),
      userId: principal?.userId ?? null,
      guestToken: principal ? null : guestToken,
    };
  }

  // seller / admin: autenticación + CSRF obligatorios.
  const auth = await requirePrincipalFromRequest(req);
  if ("response" in auth) return auth.response;
  const principal = auth.principal;

  const csrfError = verifyCsrf(req, principal.userId);
  if (csrfError) return csrfError;

  if (context === "seller") {
    const stallIds = await sellerStallIds(principal.userId);
    if (!stallIds.length) {
      return NextResponse.json(
        {
          ok: true,
          data: {
            reply:
              "Tu cuenta no tiene puestos asignados. Pide a tu administrador que te asigne uno.",
            suggestions: ["Ayuda"],
          },
        },
        { status: 200 },
      );
    }
    return {
      context,
      principal,
      stallIds,
      dataContext: await sellerDataContext(stallIds).catch(() => ""),
      userId: principal.userId,
      guestToken: null,
    };
  }

  // admin
  const roles = principal.roles ?? [];
  if (!roles.some((r) => ADMIN_ROLES.includes(r))) {
    return NextResponse.json(
      { ok: false, error: "Permiso insuficiente" },
      { status: 403 },
    );
  }
  return {
    context,
    principal,
    stallIds: null,
    dataContext: await adminDataContext().catch(() => ""),
    userId: principal.userId,
    guestToken: null,
  };
}
