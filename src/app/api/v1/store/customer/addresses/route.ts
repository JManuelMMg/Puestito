import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ok, fail, parseBody, sanitizeString } from "@/lib/api";
import { getPrincipalFromRequest } from "@/lib/api";

export const dynamic = "force-dynamic";

const addressSchema = z.object({
  label: z.string().trim().max(40).optional(),
  recipientName: z.string().trim().min(1).max(120),
  phone: z.string().trim().max(20).optional(),
  line1: z.string().trim().min(3).max(200),
  line2: z.string().trim().max(200).optional(),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().max(80).optional(),
  postalCode: z.string().trim().max(10).optional(),
  country: z.string().trim().max(4).default("MX"),
  isDefault: z.boolean().optional(),
});

/** GET /api/v1/store/customer/addresses — direcciones del comprador. */
export async function GET(req: NextRequest) {
  const principal = await getPrincipalFromRequest(req);
  if (!principal) return fail("No autenticado", 401);

  const addresses = await prisma.storeAddress.findMany({
    where: { userId: principal.userId },
    orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
  });
  return ok({ addresses });
}

/** POST /api/v1/store/customer/addresses — crea dirección. */
export async function POST(req: NextRequest) {
  const principal = await getPrincipalFromRequest(req);
  if (!principal) return fail("No autenticado", 401);

  const { data, error } = await parseBody(req, addressSchema);
  if (error) return error;

  const created = await prisma.$transaction(async (tx) => {
    if (data.isDefault) {
      await tx.storeAddress.updateMany({
        where: { userId: principal.userId },
        data: { isDefault: false },
      });
    }
    const count = await tx.storeAddress.count({ where: { userId: principal.userId } });
    return tx.storeAddress.create({
      data: {
        userId: principal.userId,
        label: data.label ? sanitizeString(data.label) : null,
        recipientName: sanitizeString(data.recipientName),
        phone: data.phone ?? null,
        line1: sanitizeString(data.line1),
        line2: data.line2 ? sanitizeString(data.line2) : null,
        city: sanitizeString(data.city),
        state: data.state ? sanitizeString(data.state) : null,
        postalCode: data.postalCode ?? null,
        country: data.country,
        isDefault: data.isDefault ?? count === 0,
      },
    });
  });

  return ok({ address: created }, { status: 201 });
}
