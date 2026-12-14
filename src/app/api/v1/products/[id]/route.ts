import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ok, fail, parseBody, requirePermissionFromRequest, canAccessStall } from "@/lib/api";
import { audit } from "@/lib/audit";
import { verifyCsrf } from "@/lib/security";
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
  content: z.string().trim().max(40).nullable().optional(),
  packSize: z.number().int().min(1).max(1000).nullable().optional(),
  categoryId: z.string().nullable().optional(),
  imageUrl: z.string().url().nullable().optional().or(z.literal("")),
  status: z.nativeEnum(ProductStatus).optional(),
  isFavorite: z.boolean().optional(),
  trackStock: z.boolean().optional(),
  stockMin: z.number().min(0).nullable().optional(),
});

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requirePermissionFromRequest(req, "product:read");
  if ("response" in auth) return auth.response;

  const { id } = await params;
  const product = await prisma.product.findUnique({
    where: { id },
    include: {
      inventory: { include: { movements: { take: 20, orderBy: { createdAt: "desc" } } } },
      category: true,
      stall: { select: { id: true, stallId: true } },
    },
  });
  if (!product) return fail("Producto no encontrado", 404);

  // Validar acceso al stall del producto
  if (!canAccessStall(auth.principal, product.stallId)) {
    return fail("Sin acceso a ese puesto", 403);
  }

  return ok({ product });
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requirePermissionFromRequest(req, "product:write");
  if ("response" in auth) return auth.response;

  // Verificar CSRF token
  const csrfError = verifyCsrf(req, auth.principal.userId);
  if (csrfError) return csrfError;

  const { id } = await params;
  const { data, error } = await parseBody(req, patchSchema);
  if (error) return error;

  // Verificar que el producto existe y validar acceso
  const existing = await prisma.product.findUnique({
    where: { id },
    select: { stallId: true },
  });
  if (!existing) return fail("Producto no encontrado", 404);
  if (!canAccessStall(auth.principal, existing.stallId)) {
    return fail("Sin acceso a ese puesto", 403);
  }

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
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requirePermissionFromRequest(req, "product:delete");
  if ("response" in auth) return auth.response;

  // Verificar CSRF token
  const csrfError = verifyCsrf(req, auth.principal.userId);
  if (csrfError) return csrfError;

  const { id } = await params;

  // Verificar que el producto existe y validar acceso
  const existing = await prisma.product.findUnique({
    where: { id },
    select: { stallId: true },
  });
  if (!existing) return fail("Producto no encontrado", 404);
  if (!canAccessStall(auth.principal, existing.stallId)) {
    return fail("Sin acceso a ese puesto", 403);
  }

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
