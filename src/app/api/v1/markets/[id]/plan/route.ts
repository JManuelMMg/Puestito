import { NextRequest } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ok, fail, parseBody, requirePermissionFromRequest, getPrincipalFromRequest, canAccessMarket } from "@/lib/api";
import { verifyCsrf } from "@/lib/security";
import { audit } from "@/lib/audit";
import {
  distanceMeters,
  pointInPolygon,
  polygonAreaM2,
  polygonCenter,
  polygonDimensions,
  PLAN_LIMITS,
  type LatLngPoint,
} from "@/lib/geo";

export const dynamic = "force-dynamic";

const point = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) });
const polygon = z.array(point).min(3).max(PLAN_LIMITS.maxVertices);

const num = (v: unknown) => (v == null ? null : Number(v));
const asPolygon = (v: unknown): LatLngPoint[] | null => {
  const r = polygon.safeParse(v);
  return r.success ? r.data : null;
};

/**
 * GET /api/v1/markets/[id]/plan — plano del mercado: centro, contorno de la plaza y el
 * espacio de cada puesto con su área y medidas. Es público (lo usa el registro del vendedor),
 * pero el nombre del puesto que ocupa cada espacio solo se muestra si ya está aprobado.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const principal = await getPrincipalFromRequest(req);
  const privileged = !!principal && canAccessMarket(principal, id);

  const market = await prisma.market.findUnique({
    where: { id },
    select: { id: true, name: true, address: true, latitude: true, longitude: true, boundary: true, status: true },
  });
  if (!market || (!privileged && market.status !== "ACTIVE")) return fail("Mercado no encontrado", 404);

  const [spaces, stalls] = await Promise.all([
    prisma.stallSpace.findMany({ where: { marketId: id }, orderBy: { number: "asc" } }),
    prisma.stall.findMany({
      where: { marketId: id },
      select: { id: true, number: true, name: true, status: true, latitude: true, longitude: true },
      orderBy: { number: "asc" },
    }),
  ]);
  const byNumber = new Map(stalls.map((s) => [s.number, s]));

  return ok({
    market: {
      id: market.id,
      name: market.name,
      address: market.address,
      lat: num(market.latitude),
      lng: num(market.longitude),
      boundary: asPolygon(market.boundary),
    },
    spaces: spaces.map((s) => {
      const poly = asPolygon(s.polygon) ?? [];
      const stall = byNumber.get(s.number);
      const d = polygonDimensions(poly);
      return {
        number: s.number,
        zone: s.zone,
        polygon: poly,
        areaM2: Math.round(s.areaM2 * 10) / 10,
        width: Math.round(d.width * 10) / 10,
        length: Math.round(d.length * 10) / 10,
        taken: !!stall,
        drawnBy: s.drawnBy,
        stall: stall && (privileged || stall.status === "ACTIVE") ? { id: stall.id, name: stall.name, status: stall.status } : null,
      };
    }),
    // Solo para la administración: todos los puestos registrados con el pin que marcó su vendedor.
    ...(privileged
      ? {
          stalls: stalls.map((st) => ({
            id: st.id,
            number: st.number,
            name: st.name,
            status: st.status,
            lat: num(st.latitude),
            lng: num(st.longitude),
          })),
        }
      : {}),
  });
}

const putSchema = z.object({
  center: point.nullable().optional(),
  boundary: polygon.nullable().optional(),
  spaces: z
    .array(
      z.object({
        number: z.string().trim().min(1).max(12).regex(/^[\p{L}\p{N} -]+$/u),
        zone: z.string().trim().max(60).nullable().optional(),
        polygon,
      }),
    )
    .max(PLAN_LIMITS.maxSpaces),
});

/**
 * PUT /api/v1/markets/[id]/plan — guarda el plano completo (centro, contorno y espacios).
 * Reemplaza los espacios anteriores en una sola transacción. Solo administración del mercado.
 * Los puestos ya registrados con un número del plano reciben su pin en el centro de su espacio
 * cuando no tenían ubicación o la tenían fuera de él.
 */
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requirePermissionFromRequest(req, "market:write");
  if ("response" in auth) return auth.response;
  const csrfError = verifyCsrf(req, auth.principal.userId);
  if (csrfError) return csrfError;
  const { id } = await params;
  if (!canAccessMarket(auth.principal, id)) return fail("Permiso insuficiente", 403);

  const { data, error } = await parseBody(req, putSchema);
  if (error) return error;

  const market = await prisma.market.findUnique({ where: { id }, select: { id: true, organizationId: true, latitude: true, longitude: true } });
  if (!market) return fail("Mercado no encontrado", 404);

  const center =
    data.center ?? (market.latitude != null && market.longitude != null ? { lat: Number(market.latitude), lng: Number(market.longitude) } : null);
  if (!center) return fail("Primero marca dónde está el mercado en el mapa.", 422);

  const farFromMarket = (poly: LatLngPoint[]) => poly.some((p) => distanceMeters(center, p) > PLAN_LIMITS.maxRadiusM);
  if (data.boundary && farFromMarket(data.boundary)) return fail("El contorno de la plaza queda demasiado lejos del mercado.", 422);

  const seen = new Set<string>();
  const rows: { number: string; zone: string | null; polygon: LatLngPoint[]; areaM2: number }[] = [];
  for (const s of data.spaces) {
    const number = s.number.toUpperCase();
    if (seen.has(number)) return fail(`El número de puesto ${number} está repetido en el plano.`, 422);
    seen.add(number);
    const areaM2 = polygonAreaM2(s.polygon);
    if (areaM2 < PLAN_LIMITS.minStallM2) return fail(`El puesto ${number} es demasiado pequeño (${areaM2.toFixed(2)} m²).`, 422);
    if (areaM2 > PLAN_LIMITS.maxStallM2) return fail(`El puesto ${number} es demasiado grande (${Math.round(areaM2)} m²).`, 422);
    if (farFromMarket(s.polygon)) return fail(`El puesto ${number} quedó lejos del mercado. Revisa el dibujo.`, 422);
    rows.push({ number, zone: s.zone?.trim() || null, polygon: s.polygon, areaM2 });
  }

  const stalls = await prisma.stall.findMany({
    where: { marketId: id, number: { in: [...seen] } },
    select: { id: true, number: true, latitude: true, longitude: true },
  });
  // Un espacio que trazó el vendedor y la administración no movió sigue siendo "del vendedor"
  // (él lo puede ajustar). Si la administración lo cambió, queda como medido por ella.
  const previous = await prisma.stallSpace.findMany({ where: { marketId: id }, select: { number: true, polygon: true, drawnBy: true } });
  const sellerDrawn = new Map(previous.filter((p) => p.drawnBy === "SELLER").map((p) => [p.number, JSON.stringify(p.polygon)]));
  const drawnByOf = (r: { number: string; polygon: unknown }) =>
    sellerDrawn.get(r.number) === JSON.stringify(r.polygon) ? "SELLER" : "ADMIN";

  const pinUpdates = stalls.flatMap((st) => {
    const space = rows.find((r) => r.number === st.number)!;
    const cur = st.latitude != null && st.longitude != null ? { lat: Number(st.latitude), lng: Number(st.longitude) } : null;
    if (cur && pointInPolygon(cur, space.polygon)) return [];
    const c = polygonCenter(space.polygon);
    return [prisma.stall.update({ where: { id: st.id }, data: { latitude: c.lat, longitude: c.lng, zone: space.zone ?? undefined } })];
  });

  await prisma.$transaction(
    [
      prisma.market.update({
        where: { id },
        data: {
          latitude: center.lat,
          longitude: center.lng,
          ...(data.boundary !== undefined ? { boundary: data.boundary ?? Prisma.JsonNull } : {}),
        },
      }),
      prisma.stallSpace.deleteMany({ where: { marketId: id } }),
      prisma.stallSpace.createMany({
        data: rows.map((r) => ({ marketId: id, number: r.number, zone: r.zone, polygon: r.polygon, areaM2: r.areaM2, drawnBy: drawnByOf(r) })),
      }),
      ...pinUpdates,
    ],
  );

  await audit({
    actorId: auth.principal.userId,
    marketId: id,
    organizationId: market.organizationId,
    action: "market.plan_update",
    entityType: "Market",
    entityId: id,
    metadata: { spaces: rows.length, boundary: !!data.boundary, stallsRepinned: pinUpdates.length },
  });

  return ok({ spaces: rows.length, stallsRepinned: pinUpdates.length });
}
