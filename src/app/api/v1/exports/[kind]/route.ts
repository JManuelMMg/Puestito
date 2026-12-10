import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { fail, requirePermissionFromRequest } from "@/lib/api";

export const dynamic = "force-dynamic";

const KINDS = ["sales", "payments", "orders", "products"] as const;
type Kind = (typeof KINDS)[number];

const ADMIN_ROLES = ["SUPER_ADMIN", "ORGANIZATION_ADMIN", "MARKET_ADMIN", "MARKET_SUPERVISOR", "ANALYST"];

function csvCell(v: unknown): string {
  const s = v == null ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function toCsv(headers: string[], rows: unknown[][]): string {
  const lines = [headers.join(","), ...rows.map((r) => r.map(csvCell).join(","))];
  return "﻿" + lines.join("\n");
}

/** GET /api/v1/exports/[kind] — descarga CSV con scope de permisos. */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ kind: string }> },
) {
  const { kind } = await params;
  if (!KINDS.includes(kind as Kind)) return fail("Exportación no disponible", 404);

  const permission = kind === "orders" ? "order:read" : kind === "products" ? "product:read" : kind === "payments" ? "payment:read" : "sale:read";
  const auth = await requirePermissionFromRequest(req, permission);
  if ("response" in auth) return auth.response;
  const { principal } = auth;

  const isAdmin = principal.roles.some((r) => ADMIN_ROLES.includes(r));
  const sp = req.nextUrl.searchParams;
  const from = sp.get("from") ? new Date(sp.get("from")!) : undefined;
  const to = sp.get("to") ? new Date(sp.get("to")!) : undefined;
  const dateFilter = from || to ? { createdAt: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {};
  const scope = isAdmin ? {} : { stallId: { in: principal.stallIds } };

  let csv = "";
  let filename = `${kind}.csv`;

  if (kind === "sales") {
    const sales = await prisma.sale.findMany({
      where: { ...scope, ...(sp.get("stallId") ? { stallId: sp.get("stallId")! } : {}), ...dateFilter },
      include: { stall: { select: { number: true, name: true } }, items: true, payments: true, customer: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 5000,
    });
    csv = toCsv(
      ["folio", "fecha", "puesto", "cliente", "estatus", "subtotal", "descuento", "total", "metodos_pago", "items"],
      sales.map((s) => [
        s.number,
        s.createdAt.toISOString(),
        `P${s.stall.number} ${s.stall.name}`,
        s.customer?.name ?? "",
        s.status,
        Number(s.subtotal),
        Number(s.discountTotal),
        Number(s.total),
        s.payments.map((p) => `${p.method}:${p.status}`).join(" | "),
        s.items.map((i) => `${Number(i.quantity)}x ${i.name}`).join(" | "),
      ]),
    );
  } else if (kind === "payments") {
    const payments = await prisma.payment.findMany({
      where: { ...scope, ...dateFilter },
      include: { stall: { select: { number: true } }, sale: { select: { number: true } } },
      orderBy: { createdAt: "desc" },
      take: 5000,
    });
    csv = toCsv(
      ["fecha", "fecha_pago", "puesto", "venta", "metodo", "proveedor", "estatus", "monto", "referencia_externa"],
      payments.map((p) => [
        p.createdAt.toISOString(),
        p.paidAt?.toISOString() ?? "",
        `P${p.stall.number}`,
        p.sale?.number ?? "",
        p.method,
        p.provider,
        p.status,
        Number(p.amount),
        p.externalId ?? p.providerRef ?? "",
      ]),
    );
  } else if (kind === "orders") {
    const orders = await prisma.marketplaceOrder.findMany({
      where: { ...scope, ...dateFilter },
      include: { stall: { select: { number: true } }, items: true },
      orderBy: { createdAt: "desc" },
      take: 5000,
    });
    csv = toCsv(
      ["folio", "fecha", "puesto", "cliente", "telefono", "estatus", "total", "items"],
      orders.map((o) => [
        o.number,
        o.createdAt.toISOString(),
        `P${o.stall.number}`,
        o.customerName ?? "",
        o.customerPhone ?? "",
        o.status,
        Number(o.total),
        o.items.map((i) => `${Number(i.quantity)}x ${i.name}`).join(" | "),
      ]),
    );
  } else {
    const products = await prisma.product.findMany({
      where: { ...(sp.get("stallId") ? { stallId: sp.get("stallId")! } : {}), ...scope },
      include: { stall: { select: { number: true } }, inventory: true, category: { select: { name: true } } },
      orderBy: { name: "asc" },
      take: 5000,
    });
    csv = toCsv(
      ["sku", "nombre", "puesto", "categoria", "precio", "costo", "unidad", "stock", "estado"],
      products.map((p) => [
        p.sku ?? "",
        p.name,
        `P${p.stall.number}`,
        p.category?.name ?? "",
        Number(p.price),
        p.costPrice != null ? Number(p.costPrice) : "",
        p.unit,
        p.inventory ? Number(p.inventory.quantity) : "",
        p.status,
      ]),
    );
  }

  filename = `${kind}_${new Date().toISOString().slice(0, 10)}.csv`;
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
