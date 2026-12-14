import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ok, fail, parseBody, requirePermissionFromRequest, canAccessStall } from "@/lib/api";
import { audit } from "@/lib/audit";
import { verifyCsrf } from "@/lib/security";
import { Unit, ProductStatus } from "@prisma/client";

export const dynamic = "force-dynamic";

const itemSchema = z.object({
  name: z.string().trim().min(1).max(160),
  price: z.number().min(0).max(1_000_000),
  costPrice: z.number().min(0).max(1_000_000).optional(),
  unit: z.nativeEnum(Unit),
  content: z.string().trim().max(40).optional(),
  packSize: z.number().int().min(1).max(1000).nullable().optional(),
  /** Existencias iniciales en la unidad de venta (paquetes, piezas o kilos). */
  initialStock: z.number().min(0).max(1_000_000).default(0),
});

const bodySchema = z.object({
  stallId: z.string(),
  items: z.array(itemSchema).min(1).max(60),
});

/**
 * POST /api/v1/products/bulk — da de alta varios productos de una vez (canasta de plantillas).
 * Todo o nada: si uno falla, no se crea ninguno. Los nombres que ya existen en el puesto se saltan.
 */
export async function POST(req: NextRequest) {
  const auth = await requirePermissionFromRequest(req, "product:write");
  if ("response" in auth) return auth.response;
  const csrfError = verifyCsrf(req, auth.principal.userId);
  if (csrfError) return csrfError;

  const { data, error } = await parseBody(req, bodySchema);
  if (error) return error;
  if (!canAccessStall(auth.principal, data.stallId)) return fail("Sin acceso a ese puesto", 403);

  // No duplicar: ni contra lo que ya tiene el puesto ni dentro de la misma canasta.
  const existing = await prisma.product.findMany({
    where: { stallId: data.stallId, status: { not: ProductStatus.ARCHIVED } },
    select: { name: true },
  });
  const seen = new Set(existing.map((p) => p.name.trim().toLowerCase()));
  const skipped: string[] = [];
  const toCreate = data.items.filter((i) => {
    const key = i.name.trim().toLowerCase();
    if (seen.has(key)) {
      skipped.push(i.name);
      return false;
    }
    seen.add(key);
    return true;
  });

  const created = await prisma.$transaction(async (tx) => {
    const out: { id: string; name: string }[] = [];
    for (const i of toCreate) {
      const p = await tx.product.create({
        data: {
          stallId: data.stallId,
          name: i.name,
          price: i.price,
          costPrice: i.costPrice ?? null,
          unit: i.unit,
          content: i.content || null,
          packSize: i.packSize ?? null,
          status: ProductStatus.ACTIVE,
          trackStock: true,
          inventory: { create: { quantity: i.initialStock } },
        },
        select: { id: true, name: true },
      });
      if (i.initialStock > 0) {
        await tx.inventoryMovement.create({
          data: {
            inventory: { connect: { productId: p.id } },
            type: "ENTRY",
            quantity: i.initialStock,
            reason: "Stock inicial (plantilla)",
          },
        });
      }
      out.push(p);
    }
    return out;
  }, { timeout: 30_000 }); // hasta 60 productos: más que los 5 s por defecto

  await audit({
    actorId: auth.principal.userId,
    action: "product.bulk_create",
    entityType: "Stall",
    entityId: data.stallId,
    metadata: { created: created.length, skipped: skipped.length },
  }).catch(() => {});

  return ok({ created, skipped }, { status: 201 });
}
