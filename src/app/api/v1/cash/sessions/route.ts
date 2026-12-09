import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ok, fail, parseBody, requirePermission } from "@/lib/api";
import { audit } from "@/lib/audit";
import { CashSessionStatus, Prisma } from "@prisma/client";

export const dynamic = "force-dynamic";

const openSchema = z.object({
  stallId: z.string(),
  openingFloat: z.number().min(0).default(0),
});

/** GET /api/v1/cash/sessions?stallId=&status=OPEN — sesiones de caja */
export async function GET(req: NextRequest) {
  const auth = await requirePermission("cash:read");
  if ("response" in auth) return auth.response;

  const stallId = req.nextUrl.searchParams.get("stallId");
  const status = req.nextUrl.searchParams.get("status");
  const sessions = await prisma.cashSession.findMany({
    where: {
      ...(stallId ? { stallId } : {}),
      ...(status ? { status: status as CashSessionStatus } : {}),
    },
    include: {
      cashRegister: { select: { id: true, name: true } },
      movements: { orderBy: { createdAt: "asc" } },
      closing: true,
    },
    orderBy: { openedAt: "desc" },
    take: 50,
  });
  return ok({ sessions });
}

/** POST /api/v1/cash/sessions — abrir caja */
export async function POST(req: NextRequest) {
  const auth = await requirePermission("cash:write");
  if ("response" in auth) return auth.response;
  const { data, error } = await parseBody(req, openSchema);
  if (error) return error;

  const open = await prisma.cashSession.findFirst({
    where: { stallId: data.stallId, status: "OPEN" },
  });
  if (open) return fail("Ya hay una sesión de caja abierta en este puesto", 409);

  const register = await prisma.cashRegister.findFirst({
    where: { stallId: data.stallId, isActive: true },
  });
  const cashRegisterId =
    register?.id ??
    (
      await prisma.cashRegister.create({
        data: { stallId: data.stallId, name: "Caja principal" },
      })
    ).id;

  const session = await prisma.cashSession.create({
    data: {
      cashRegisterId,
      stallId: data.stallId,
      openedById: auth.principal.userId,
      openingFloat: new Prisma.Decimal(data.openingFloat),
    },
  });

  await audit({
    actorId: auth.principal.userId,
    action: "cash.open",
    entityType: "CashSession",
    entityId: session.id,
  });
  return ok({ session }, { status: 201 });
}

