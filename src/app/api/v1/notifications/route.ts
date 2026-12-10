import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ok, parseBody, requirePrincipalFromRequest } from "@/lib/api";
import { verifyCsrf } from "@/lib/security";

export const dynamic = "force-dynamic";

/** GET /api/v1/notifications — notificaciones del usuario autenticado */
export async function GET(req: NextRequest) {
  const auth = await requirePrincipalFromRequest(req);
  if ("response" in auth) return auth.response;

  const unreadOnly = req.nextUrl.searchParams.get("unread") === "true";
  const notifications = await prisma.notification.findMany({
    where: {
      userId: auth.principal.userId,
      ...(unreadOnly ? { readAt: null } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  return ok({ notifications });
}

const readSchema = z.object({ ids: z.array(z.string()).optional() });

/** POST /api/v1/notifications/read — marcar como leídas */
export async function POST(req: NextRequest) {
  const auth = await requirePrincipalFromRequest(req);
  if ("response" in auth) return auth.response;

  // Verificar CSRF token
  const csrfError = verifyCsrf(req, auth.principal.userId);
  if (csrfError) return csrfError;

  const { data, error } = await parseBody(req, readSchema);
  if (error) return error;

  await prisma.notification.updateMany({
    where: {
      userId: auth.principal.userId,
      readAt: null,
      ...(data?.ids?.length ? { id: { in: data.ids } } : {}),
    },
    data: { readAt: new Date() },
  });
  return ok({ done: true });
}
