import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ok, fail, parseBody, requirePermission } from "@/lib/api";
import { audit } from "@/lib/audit";
import { StallStatus, Role } from "@prisma/client";

export const dynamic = "force-dynamic";

const patchSchema = z.object({
  number: z.string().min(1).max(20).optional(),
  name: z.string().min(2).max(120).optional(),
  description: z.string().max(500).nullable().optional(),
  categoryId: z.string().nullable().optional(),
  locationId: z.string().nullable().optional(),
  photoUrl: z.string().url().nullable().optional().or(z.literal("")),
  status: z.nativeEnum(StallStatus).optional(),
  assignMerchantUserId: z.string().optional(),
});

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const stall = await prisma.stall.findUnique({
    where: { id },
    include: {
      market: { include: { organization: { select: { id: true, name: true } } } },
      category: true,
      location: true,
      merchant: {
        include: {
          user: { select: { id: true, name: true, email: true, phone: true } },
          bankAccounts: true,
        },
      },
      members: { include: { user: { select: { id: true, name: true, email: true } } } },
      products: { where: { status: "ACTIVE" }, select: { id: true } },
    },
  });
  if (!stall) return fail("Puesto no encontrado", 404);
  return ok({ stall });
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requirePermission("stall:write");
  if ("response" in auth) return auth.response;
  const { id } = await params;
  const { data, error } = await parseBody(req, patchSchema);
  if (error) return error;

  const { assignMerchantUserId, ...updates } = data;
  const stall = await prisma.stall.update({
    where: { id },
    data: {
      ...updates,
      photoUrl: updates.photoUrl === "" ? null : updates.photoUrl,
    },
  });

  if (assignMerchantUserId) {
    const user = await prisma.user.findUnique({ where: { id: assignMerchantUserId } });
    if (user) {
      await prisma.stallMember.upsert({
        where: { stallId_userId: { stallId: id, userId: user.id } },
        create: { stallId: id, userId: user.id, role: Role.MERCHANT },
        update: { role: Role.MERCHANT },
      });
      await prisma.merchant.upsert({
        where: { stallId: id },
        create: { stallId: id, userId: user.id },
        update: { userId: user.id },
      });
      await prisma.stall.update({
        where: { id },
        data: { status: StallStatus.ACTIVE },
      });
    }
  }

  await audit({
    actorId: auth.principal.userId,
    marketId: stall.marketId,
    action: "stall.update",
    entityType: "Stall",
    entityId: id,
    metadata: data,
  });
  return ok({ stall });
}
