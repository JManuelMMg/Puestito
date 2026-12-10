import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ok, fail, parseBody, requirePermissionFromRequest } from "@/lib/api";
import { audit } from "@/lib/audit";
import { verifyCsrf } from "@/lib/security";

export const dynamic = "force-dynamic";

const createSchema = z.object({
  name: z.string().min(2).max(120),
  slug: z.string().min(2).max(60).regex(/^[a-z0-9-]+$/),
  description: z.string().max(500).optional(),
  timezone: z.string().max(60).optional(),
});

export async function GET(req: Request) {
  const auth = await requirePermissionFromRequest(req, "org:read");
  if ("response" in auth) return auth.response;
  const { principal } = auth;

  const orgs = await prisma.organization.findMany({
    where: principal.isSuperAdmin
      ? {}
      : { members: { some: { userId: principal.userId } } },
    include: { _count: { select: { markets: true } } },
    orderBy: { createdAt: "desc" },
  });
  return ok({ organizations: orgs });
}

export async function POST(req: NextRequest) {
  const auth = await requirePermissionFromRequest(req, "org:write");
  if ("response" in auth) return auth.response;
  const { principal } = auth;

  // Verificar CSRF token
  const csrfError = verifyCsrf(req, principal.userId);
  if (csrfError) return csrfError;

  const { data, error } = await parseBody(req, createSchema);
  if (error) return error;

  const slugTaken = await prisma.organization.findUnique({ where: { slug: data.slug } });
  if (slugTaken) return fail("Ese slug ya está en uso", 409);

  const org = await prisma.organization.create({
    data: {
      name: data.name,
      slug: data.slug,
      description: data.description,
      timezone: data.timezone ?? "America/Mexico_City",
      members: {
        create: { userId: principal.userId, role: "ORGANIZATION_ADMIN" },
      },
    },
    include: { members: { include: { user: { select: { id: true, name: true, email: true } } } } },
  });

  await audit({
    actorId: principal.userId,
    organizationId: org.id,
    action: "organization.create",
    entityType: "Organization",
    entityId: org.id,
  });
  return ok({ organization: org }, { status: 201 });
}
