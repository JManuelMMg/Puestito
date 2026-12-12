import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ok, fail, parseBody } from "@/lib/api";
import { clientIp, consumeRateLimit, tooManyRequests } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

async function summary(stallId: string) {
  const agg = await prisma.stallReview.aggregate({
    where: { stallId },
    _avg: { rating: true },
    _count: { _all: true },
  });
  return {
    ratingAvg: agg._avg.rating != null ? Math.round(agg._avg.rating * 10) / 10 : null,
    reviewCount: agg._count._all,
  };
}

/** GET /api/v1/stalls/[id]/reviews — calificación y opiniones públicas. */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const stall = await prisma.stall.findUnique({ where: { id }, select: { id: true } });
  if (!stall) return fail("Puesto no encontrado", 404);

  const [sum, reviews] = await Promise.all([
    summary(id),
    prisma.stallReview.findMany({
      where: { stallId: id },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
  ]);
  return ok({ ...sum, reviews });
}

const reviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().max(500).optional().or(z.literal("")),
  name: z.string().max(80).optional().or(z.literal("")),
  customerId: z.string().optional().or(z.literal("")),
});

/** POST /api/v1/stalls/[id]/reviews — cualquier visitante puede calificar. */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const rl = await consumeRateLimit(`review-stall:${clientIp(req)}`, 10, 3600000);
  if (!rl.allowed) return tooManyRequests(rl.retryAfterSec);
  const { id } = await params;
  const stall = await prisma.stall.findUnique({ where: { id }, select: { id: true, status: true } });
  if (!stall || stall.status !== "ACTIVE") return fail("Puesto no encontrado", 404);

  const { data, error } = await parseBody(req, reviewSchema);
  if (error) return error;

  let customerId: string | null = null;
  if (data.customerId) {
    const customer = await prisma.customer.findUnique({
      where: { id: data.customerId },
      select: { id: true },
    });
    customerId = customer?.id ?? null;
  }

  await prisma.stallReview.create({
    data: {
      stallId: id,
      rating: data.rating,
      comment: data.comment || null,
      authorName: data.name || null,
      customerId,
    },
  });

  return ok(await summary(id), { status: 201 });
}
