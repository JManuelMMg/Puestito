import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { ZodSchema } from "zod";
import { prisma } from "@/lib/prisma";
import { authOptions } from "@/utils/auth";
import { principalFromUser, PuestitoPrincipal, hasPermission } from "@/lib/authz";
import { Role } from "@prisma/client";

export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json({ ok: true, data }, init);
}

export function fail(message: string, status = 400, extra?: Record<string, unknown>) {
  return NextResponse.json({ ok: false, error: message, ...extra }, { status });
}

export async function parseBody<S extends ZodSchema>(req: Request, schema: S) {
  const json = await req.json().catch(() => null);
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    return { error: fail("Datos inválidos", 422, { issues: parsed.error.issues }) };
  }
  return { data: parsed.data as S extends ZodSchema<infer O> ? O : never };
}

/** Devuelve el principal Puestito autenticado o null (para rutas públicas- staff). */
export async function getPrincipal(): Promise<PuestitoPrincipal | null> {
  const session = await getServerSession(authOptions);
  const puestitoUserId = session?.puestito?.userId;
  if (!puestitoUserId) return null;

  const user = await prisma.user.findUnique({
    where: { id: puestitoUserId },
    include: {
      roles: true,
      memberships: true,
      marketMemberships: true,
      stallMemberships: true,
    },
  });
  if (!user || !user.isActive) return null;
  return principalFromUser(user);
}

export async function requirePrincipal(): Promise<
  { principal: PuestitoPrincipal } | { response: NextResponse }
> {
  const principal = await getPrincipal();
  if (!principal) return { response: fail("No autenticado", 401) };
  return { principal };
}

export async function requirePermission(
  permission: string,
): Promise<{ principal: PuestitoPrincipal } | { response: NextResponse }> {
  const result = await requirePrincipal();
  if ("response" in result) return result;
  if (!hasPermission(result.principal.roles, permission)) {
    return { response: fail("Permiso insuficiente", 403) };
  }
  return result;
}

/** Carga el rol del usuario dentro de un mercado (para scoping). */
export async function roleInMarket(userId: string, marketId: string): Promise<Role | null> {
  const m = await prisma.marketMember.findUnique({
    where: { marketId_userId: { marketId, userId } },
    select: { role: true },
  });
  if (m) return m.role;
  // Si es admin de la org dueña del mercado
  const market = await prisma.market.findUnique({
    where: { id: marketId },
    select: { organizationId: true },
  });
  if (!market) return null;
  const om = await prisma.organizationMember.findUnique({
    where: {
      organizationId_userId: { organizationId: market.organizationId, userId },
    },
    select: { role: true },
  });
  return om?.role ?? null;
}
