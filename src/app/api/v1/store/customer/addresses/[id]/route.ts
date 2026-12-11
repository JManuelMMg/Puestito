import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ok, fail, parseBody } from "@/lib/api";
import { getPrincipalFromRequest } from "@/lib/api";

export const dynamic = "force-dynamic";

const patchSchema = z.object({
  label: z.string().trim().max(40).nullable().optional(),
  recipientName: z.string().trim().min(1).max(120).optional(),
  phone: z.string().trim().max(20).nullable().optional(),
  line1: z.string().trim().min(3).max(200).optional(),
  line2: z.string().trim().max(200).nullable().optional(),
  city: z.string().trim().min(2).max(80).optional(),
  state: z.string().trim().max(80).nullable().optional(),
  postalCode: z.string().trim().max(10).nullable().optional(),
  isDefault: z.boolean().optional(),
});

async function ownAddress(req: NextRequest, id: string) {
  const principal = await getPrincipalFromRequest(req);
  if (!principal) return { error: fail("No autenticado", 401) } as const;
  const address = await prisma.storeAddress.findFirst({
    where: { id, userId: principal.userId },
  });
  if (!address) return { error: fail("Dirección no encontrada", 404) } as const;
  return { principal, address } as const;
}

/** PATCH /api/v1/store/customer/addresses/[id] */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const found = await ownAddress(req, id);
  if ("error" in found) return found.error;

  const { data, error } = await parseBody(req, patchSchema);
  if (error) return error;

  const updated = await prisma.$transaction(async (tx) => {
    if (data.isDefault) {
      await tx.storeAddress.updateMany({
        where: { userId: found.principal!.userId, id: { not: id } },
        data: { isDefault: false },
      });
    }
    return tx.storeAddress.update({ where: { id }, data });
  });
  return ok({ address: updated });
}

/** DELETE /api/v1/store/customer/addresses/[id] */
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const found = await ownAddress(req, id);
  if ("error" in found) return found.error;

  await prisma.storeAddress.delete({ where: { id } });
  return ok({ deleted: true });
}
