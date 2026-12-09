import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ok, fail, parseBody, requirePermission } from "@/lib/api";
import { audit } from "@/lib/audit";
import { Unit, ProductStatus } from "@prisma/client";

export const dynamic = "force-dynamic";

const patchSchema = z.object({
  name: z.string().min(1).max(160).optional(),
  description: z.string().max(1000).nullable().optional(),
  sku: z.string().max(60).nullable().optional(),
  price: z.number().min(0).optional(),
  promoPrice: z.number().min(0).nullable().optional(),
  costPrice: z.number().min(0).nullable().optional(),
  unit: z.nativeEnum(Unit).optional(),
  categoryId: z.string().nullable().optional(),
  imageUrl: z.string().url().nullable().optional().or(z.literal("")),
  status: z.nativeEnum(ProductStatus).optional(),
  isFavorite: z.boolean().optional(),
  trackStock: z.boolean().optional(),
  stockMin: z.number().min(0).nullable().optional(),
});

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const product = await prisma.product.findUnique({
    where: { id },
    include: { inventory: { include: { movements: { take: 20, orderBy: { createdAt: "desc" } } } }, category: true },
  });
  if (!product) return fail("Producto no encontrado", 404);
  return ok({ product });
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requirePermission("product:write");
  if ("response" in auth) return auth.response;
  const { id } = await params;
  const { data, error } = await parseBody(req, patchSchema);
  if (error) return error;

  const product = await prisma.product.update({
    where: { id },
    data: { ...data, imageUrl: data.imageUrl === "" ? null : data.imageUrl },
  });
  await audit({
    actorId: auth.principal.userId,
    action: "product.update",
    entityType: "Product",
    entityId: id,
    metadata: data,
  });
  return ok({ product });
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requirePermission("product:delete");
  if ("response" in auth) return auth.response;
  const { id } = await params;

  const product = await prisma.product.update({
    where: { id },
    data: { status: ProductStatus.ARCHIVED },
  });
  await audit({
    actorId: auth.principal.userId,
    action: "product.archive",
    entityType: "Product",
    entityId: id,
  });
  return ok({ product });
}
