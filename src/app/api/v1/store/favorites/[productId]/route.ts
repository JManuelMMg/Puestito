import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, fail } from "@/lib/api";
import { getPrincipalFromRequest } from "@/lib/api";

export const dynamic = "force-dynamic";

async function principalOr401(req: NextRequest) {
  const principal = await getPrincipalFromRequest(req);
  if (!principal) return { error: fail("No autenticado", 401) } as const;
  return { principal } as const;
}

/** POST /api/v1/store/favorites — agrega producto a favoritos. */
export async function POST(req: NextRequest) {
  const auth = await principalOr401(req);
  if ("error" in auth) return auth.error;

  const body = await req.json().catch(() => null);
  const productId = typeof body?.productId === "string" ? body.productId : null;
  if (!productId) return fail("productId requerido", 422);

  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product) return fail("Producto no encontrado", 404);

  const fav = await prisma.userFavorite.upsert({
    where: { userId_productId: { userId: auth.principal!.userId, productId } },
    create: { userId: auth.principal!.userId, productId },
    update: {},
  });
  return ok({ favorite: fav }, { status: 201 });
}

/** DELETE /api/v1/store/favorites — quita producto de favoritos. */
export async function DELETE(req: NextRequest) {
  const auth = await principalOr401(req);
  if ("error" in auth) return auth.error;

  const body = await req.json().catch(() => null);
  const productId = typeof body?.productId === "string" ? body.productId : null;
  if (!productId) return fail("productId requerido", 422);

  await prisma.userFavorite.deleteMany({
    where: { userId: auth.principal!.userId, productId },
  });
  return ok({ removed: true });
}
