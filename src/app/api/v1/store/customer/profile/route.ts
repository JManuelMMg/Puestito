import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ok, fail, parseBody } from "@/lib/api";
import { getPrincipalFromRequest } from "@/lib/api";

export const dynamic = "force-dynamic";

const patchSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  phone: z.string().trim().max(20).nullable().optional(),
});

/** GET /api/v1/store/customer/profile — perfil del comprador autenticado. */
export async function GET(req: NextRequest) {
  const principal = await getPrincipalFromRequest(req);
  if (!principal) return fail("No autenticado", 401);

  const user = await prisma.user.findUnique({
    where: { id: principal.userId },
    select: { id: true, email: true, name: true, phone: true, createdAt: true },
  });
  if (!user) return fail("Usuario no encontrado", 404);
  return ok({ profile: user });
}

/** PATCH /api/v1/store/customer/profile — actualiza nombre/teléfono. */
export async function PATCH(req: NextRequest) {
  const principal = await getPrincipalFromRequest(req);
  if (!principal) return fail("No autenticado", 401);

  const { data, error } = await parseBody(req, patchSchema);
  if (error) return error;

  const user = await prisma.user.update({
    where: { id: principal.userId },
    data: {
      ...(data.name !== undefined ? { name: data.name } : {}),
      ...(data.phone !== undefined ? { phone: data.phone } : {}),
    },
    select: { id: true, email: true, name: true, phone: true },
  });
  return ok({ profile: user });
}
