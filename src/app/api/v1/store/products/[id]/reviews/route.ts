import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ok, fail, parseBody, getPrincipalFromRequest } from "@/lib/api";
import { sanitizeString } from "@/lib/api";
import { clientIp, consumeRateLimit, tooManyRequests } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/** GET /api/v1/store/products/[id]/reviews — reseñas públicas del producto. */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const sp = req.nextUrl.searchParams;
  const page = Math.max(1, Number(sp.get("page") ?? 1) || 1);
  const take = Math.min(50, Math.max(1, Number(sp.get("take") ?? 10) || 10));

  const [reviews, total] = await Promise.all([
    prisma.productReview.findMany({
      where: { productId: id },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * take,
      take,
      select: {
        id: true,
        rating: true,
        comment: true,
        authorName: true,
        verified: true,
        createdAt: true,
        user: { select: { name: true } },
      },
    }),
    prisma.productReview.count({ where: { productId: id } }),
  ]);

  return ok({
    reviews: reviews.map((r) => ({
      id: r.id,
      rating: r.rating,
      comment: r.comment,
      authorName: r.authorName ?? r.user?.name ?? "Cliente",
      verified: r.verified,
      createdAt: r.createdAt,
    })),
    page,
    take,
    total,
    pages: Math.ceil(total / take),
  });
}

const reviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(1000).optional(),
});

/** POST /api/v1/store/products/[id]/reviews — requiere comprador autenticado. */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const rl = await consumeRateLimit(`review-product:${clientIp(req)}`, 10, 3600000);
  if (!rl.allowed) return tooManyRequests(rl.retryAfterSec);
  const principal = await getPrincipalFromRequest(req);
  if (!principal) return fail("Inicia sesión para dejar una reseña", 401);

  const { id } = await params;
  const product = await prisma.product.findUnique({ where: { id } });
  if (!product || product.status !== "ACTIVE") return fail("Producto no encontrado", 404);

  const { data, error } = await parseBody(req, reviewSchema);
  if (error) return error;

  // Una reseña por usuario/producto: upsert.
  const existing = await prisma.productReview.findFirst({
    where: { productId: id, userId: principal.userId },
  });

  // verified = el usuario tiene un pedido completado con ese producto.
  const purchased = await prisma.marketplaceOrderItem.findFirst({
    where: {
      productId: id,
      order: {
        customerUserId: principal.userId,
        status: "COMPLETED",
      },
    },
    select: { id: true },
  });

  const payload = {
    rating: data.rating,
    comment: data.comment ? sanitizeString(data.comment) : null,
    verified: Boolean(purchased),
  };

  const review = existing
    ? await prisma.productReview.update({
        where: { id: existing.id },
        data: payload,
      })
    : await prisma.productReview.create({
        data: { productId: id, userId: principal.userId, authorName: principal.name ?? null, ...payload },
      });

  return ok({ review }, { status: existing ? 200 : 201 });
}
