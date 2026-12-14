import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ok, fail, parseBody, requirePermissionFromRequest, canAccessStall } from "@/lib/api";
import { audit } from "@/lib/audit";
import { verifyCsrf } from "@/lib/security";
import { Unit, ProductStatus } from "@prisma/client";

export const dynamic = "force-dynamic";

const productSchema = z.object({
  stallId: z.string(),
  name: z.string().min(1).max(160),
  description: z.string().max(1000).optional(),
  sku: z.string().max(60).optional(),
  price: z.number().min(0),
  promoPrice: z.number().min(0).nullable().optional(),
  costPrice: z.number().min(0).optional(),
  unit: z.nativeEnum(Unit).default("PIECE"),
  content: z.string().trim().max(40).optional(),
  packSize: z.number().int().min(1).max(1000).nullable().optional(),
  categoryId: z.string().optional(),
  imageUrl: z.string().url().optional().or(z.literal("")),
  trackStock: z.boolean().default(true),
  stockMin: z.number().min(0).optional(),
  initialStock: z.number().min(0).optional(),
});

export async function GET(req: NextRequest) {
  const auth = await requirePermissionFromRequest(req, "product:read");
  if ("response" in auth) return auth.response;

  const stallId = req.nextUrl.searchParams.get("stallId");
  const q = req.nextUrl.searchParams.get("q");

  // Validar acceso al stallId si se proporciona
  if (stallId && !canAccessStall(auth.principal, stallId)) {
    return fail("Sin acceso a ese puesto", 403);
  }

  const products = await prisma.product.findMany({
    where: {
      ...(stallId ? { stallId } : {}),
      ...(q ? { name: { contains: q, mode: "insensitive" } } : {}),
      // Scoping: merchants solo ven sus productos
      ...(!auth.principal.isSuperAdmin &&
      !auth.principal.roles.some((r) => ["SUPER_ADMIN", "ORGANIZATION_ADMIN", "MARKET_ADMIN", "MARKET_SUPERVISOR", "ANALYST"].includes(r))
        ? { stallId: { in: auth.principal.stallIds } }
        : {}),
    },
    include: {
      category: { select: { id: true, name: true } },
      stall: { select: { id: true, number: true, name: true, marketId: true } },
      inventory: { select: { quantity: true } },
    },
    orderBy: { name: "asc" },
    take: 200,
  });
  return ok({ products });
}

export async function POST(req: NextRequest) {
  const auth = await requirePermissionFromRequest(req, "product:write");
  if ("response" in auth) return auth.response;

  // Verificar CSRF token
  const csrfError = verifyCsrf(req, auth.principal.userId);
  if (csrfError) return csrfError;

  const { data, error } = await parseBody(req, productSchema);
  if (error) return error;

  // Validar acceso al stallId
  if (!canAccessStall(auth.principal, data.stallId)) {
    return fail("Sin acceso a ese puesto", 403);
  }

  const product = await prisma.$transaction(async (tx) => {
    const created = await tx.product.create({
      data: {
        stallId: data.stallId,
        name: data.name,
        description: data.description,
        sku: data.sku,
        price: data.price,
        promoPrice: data.promoPrice ?? null,
        costPrice: data.costPrice ?? null,
        unit: data.unit,
        content: data.content || null,
        packSize: data.packSize ?? null,
        categoryId: data.categoryId || null,
        imageUrl: data.imageUrl || null,
        trackStock: data.trackStock,
        stockMin: data.stockMin,
        status: ProductStatus.ACTIVE,
      },
    });
    if (data.trackStock) {
      await tx.inventory.create({
        data: {
          productId: created.id,
          quantity: data.initialStock ?? 0,
        },
      });
      if ((data.initialStock ?? 0) > 0) {
        await tx.inventoryMovement.create({
          data: {
            inventory: { connect: { productId: created.id } },
            type: "ENTRY",
            quantity: data.initialStock ?? 0,
            reason: "Stock inicial",
          },
        });
      }
    }
    return created;
  });

  await audit({
    actorId: auth.principal.userId,
    action: "product.create",
    entityType: "Product",
    entityId: product.id,
  });
  return ok({ product }, { status: 201 });
}
