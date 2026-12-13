import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ok, fail, parseBody, requirePrincipalFromRequest } from "@/lib/api";
import { audit } from "@/lib/audit";
import { hasPermission, type PuestitoPrincipal } from "@/lib/authz";
import { requireSameOrigin, verifyCsrf } from "@/lib/security";
import type { LatLngPoint } from "@/lib/geo";
import { checkSellerSpace, SELLER_SPACE_LIMITS, spaceNumber } from "@/lib/stall-space";

export const dynamic = "force-dynamic";

/** El comerciante de ese puesto, o alguien con stall:write (administración). */
function canEdit(principal: PuestitoPrincipal, stallId: string) {
  const isAdmin = hasPermission(principal.roles, "stall:write");
  const isOwn = principal.roles.includes("MERCHANT") && principal.stallIds.includes(stallId);
  return { allowed: isAdmin || isOwn, isAdmin };
}

const point = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) });
const putSchema = z.object({ polygon: z.array(point).min(3).max(SELLER_SPACE_LIMITS.maxVertices) });

const asPoly = (v: unknown): LatLngPoint[] => (Array.isArray(v) ? (v as LatLngPoint[]) : []);

async function loadStall(id: string) {
  return prisma.stall.findUnique({
    where: { id },
    select: {
      id: true,
      number: true,
      marketId: true,
      market: { select: { latitude: true, longitude: true, boundary: true } },
    },
  });
}

/**
 * PUT /api/v1/stalls/[id]/space — el vendedor traza el contorno de su puesto.
 * Si la administración ya lo midió en el plano, el vendedor no lo puede cambiar.
 * El pin del puesto se mueve al centro del trazo.
 */
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const originError = requireSameOrigin(req);
  if (originError) return originError;
  const auth = await requirePrincipalFromRequest(req);
  if ("response" in auth) return auth.response;
  const csrfError = verifyCsrf(req, auth.principal.userId);
  if (csrfError) return csrfError;

  const { id } = await params;
  const { allowed, isAdmin } = canEdit(auth.principal, id);
  if (!allowed) return fail("Permiso insuficiente", 403);

  const { data, error } = await parseBody(req, putSchema);
  if (error) return error;

  const stall = await loadStall(id);
  if (!stall) return fail("Puesto no encontrado", 404);
  const number = spaceNumber(stall.number);

  const spaces = await prisma.stallSpace.findMany({
    where: { marketId: stall.marketId },
    select: { number: true, polygon: true, drawnBy: true },
  });
  const current = spaces.find((s) => s.number === number);
  if (current?.drawnBy === "ADMIN" && !isAdmin) {
    return fail("La administración del mercado ya midió tu puesto. Si las medidas no son correctas, pídele que las ajuste.", 409);
  }

  const market = stall.market;
  const boundary = asPoly(market.boundary);
  const check = checkSellerSpace({
    polygon: data.polygon,
    market: {
      center: market.latitude != null && market.longitude != null ? { lat: Number(market.latitude), lng: Number(market.longitude) } : null,
      boundary: boundary.length >= 3 ? boundary : null,
    },
    others: spaces.filter((s) => s.number !== number).map((s) => ({ number: s.number, polygon: asPoly(s.polygon) })),
  });
  if (!check.ok) return fail(check.error, 422);

  const drawnBy = isAdmin && current?.drawnBy === "ADMIN" ? "ADMIN" : "SELLER";
  await prisma.$transaction([
    prisma.stallSpace.upsert({
      where: { marketId_number: { marketId: stall.marketId, number } },
      create: { marketId: stall.marketId, number, polygon: data.polygon, areaM2: check.areaM2, drawnBy },
      update: { polygon: data.polygon, areaM2: check.areaM2, drawnBy },
    }),
    prisma.stall.update({ where: { id }, data: { latitude: check.center.lat, longitude: check.center.lng } }),
  ]);

  await audit({
    actorId: auth.principal.userId,
    marketId: stall.marketId,
    action: "stall.space.update",
    entityType: "Stall",
    entityId: id,
    metadata: { number, areaM2: Math.round(check.areaM2 * 10) / 10, vertices: data.polygon.length },
  });

  const r1 = (v: number) => Math.round(v * 10) / 10;
  return ok({
    space: { number, polygon: data.polygon, areaM2: r1(check.areaM2), width: r1(check.width), length: r1(check.length), drawnBy },
    pin: check.center,
  });
}

/** DELETE /api/v1/stalls/[id]/space — quita el trazo del vendedor (los de la administración no). */
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const originError = requireSameOrigin(req);
  if (originError) return originError;
  const auth = await requirePrincipalFromRequest(req);
  if ("response" in auth) return auth.response;
  const csrfError = verifyCsrf(req, auth.principal.userId);
  if (csrfError) return csrfError;

  const { id } = await params;
  const { allowed, isAdmin } = canEdit(auth.principal, id);
  if (!allowed) return fail("Permiso insuficiente", 403);

  const stall = await loadStall(id);
  if (!stall) return fail("Puesto no encontrado", 404);
  const number = spaceNumber(stall.number);
  const removed = await prisma.stallSpace.deleteMany({
    where: { marketId: stall.marketId, number, ...(isAdmin ? {} : { drawnBy: "SELLER" }) },
  });
  if (removed.count) {
    await audit({ actorId: auth.principal.userId, marketId: stall.marketId, action: "stall.space.delete", entityType: "Stall", entityId: id, metadata: { number } });
  }
  return ok({ removed: removed.count });
}
