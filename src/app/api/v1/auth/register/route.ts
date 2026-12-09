import { NextRequest } from "next/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { ok, fail, parseBody } from "@/lib/api";
import { checkLoginAttempts, recordFailedAttempt } from "@/lib/rate-limit";

const schema = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email().max(255),
  password: z.string().min(8).max(100),
  phone: z.string().max(20).optional(),
});

/** Registro público de usuarios Puestito (sin roles; los roles llegan por invitación). */
export async function POST(req: NextRequest) {
  const { data, error } = await parseBody(req, schema);
  if (error) return error;

  // Rate limiting por IP para prevenir registro masivo
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0] ||
             req.headers.get("x-real-ip") ||
             "unknown";
  const rateCheck = checkLoginAttempts(`register:${ip}`);
  if (!rateCheck.allowed) {
    return fail("Demasiados intentos de registro. Intenta más tarde.", 429);
  }

  const email = data.email.toLowerCase().trim();
  const exists = await prisma.user.findUnique({ where: { email } });
  if (exists) {
    recordFailedAttempt(`register:${ip}`);
    return fail("Ya existe una cuenta con ese correo", 409);
  }

  const passwordHash = await bcrypt.hash(data.password, 10);
  const user = await prisma.user.create({
    data: {
      name: data.name.trim(),
      email,
      passwordHash,
      phone: data.phone,
    },
    select: { id: true, email: true, name: true, createdAt: true },
  });

  return ok({ user }, { status: 201 });
}
