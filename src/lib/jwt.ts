import { SignJWT, jwtVerify, JWTPayload } from "jose";
import { prisma } from "@/lib/prisma";
import { principalFromUser, PuestitoPrincipal } from "@/lib/authz";

const SECRET = new TextEncoder().encode(process.env.NEXTAUTH_SECRET!);
const ACCESS_TOKEN_EXPIRY = "15m"; // 15 minutes
const REFRESH_TOKEN_EXPIRY_DAYS = 30;

export interface MobileJWTPayload extends JWTPayload {
  sub: string;
  provider: "puestito";
  roles: string[];
  stallIds: string[];
  marketIds: string[];
  organizationIds: string[];
  type: "access" | "refresh";
}

/** Genera access token (JWT) para móvil */
export async function createMobileAccessToken(principal: PuestitoPrincipal): Promise<string> {
  return new SignJWT({
    sub: principal.userId,
    provider: "puestito",
    roles: principal.roles,
    stallIds: principal.stallIds,
    marketIds: principal.marketIds,
    organizationIds: principal.organizationIds,
    type: "access",
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(ACCESS_TOKEN_EXPIRY)
    .sign(SECRET);
}

/** Verifica access token y devuelve payload */
export async function verifyMobileAccessToken(token: string): Promise<MobileJWTPayload | null> {
  try {
    const { payload } = await jwtVerify(token, SECRET, { algorithms: ["HS256"] });
    return payload as unknown as MobileJWTPayload;
  } catch {
    return null;
  }
}

/** Genera refresh token opaco (almacena hash en BD) */
export async function createMobileRefreshToken(userId: string): Promise<{ token: string; expiresAt: Date }> {
  const token = crypto.randomUUID() + "." + Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url");
  const tokenHash = await hashToken(token);
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_EXPIRY_DAYS * 24 * 60 * 60 * 1000);

  await prisma.puestitoSession.create({
    data: {
      userId,
      token: tokenHash,
      expiresAt,
    },
  });

  return { token, expiresAt };
}

/** Verifica refresh token contra BD */
export async function verifyMobileRefreshToken(token: string): Promise<{ userId: string; sessionId: string } | null> {
  const tokenHash = await hashToken(token);
  const session = await prisma.puestitoSession.findUnique({
    where: { token: tokenHash },
    include: { user: { select: { id: true, isActive: true } } },
  });

  if (!session || session.userId !== (await prisma.user.findUnique({ where: { id: session.userId }, select: { id: true } }))?.id) {
    return null;
  }
  if (!session.user.isActive) return null;
  if (session.expiresAt < new Date()) return null;
  if (session.revokedAt) return null;

  return { userId: session.userId, sessionId: session.id };
}

/** Revoca refresh token (logout) */
export async function revokeMobileRefreshToken(token: string): Promise<boolean> {
  const tokenHash = await hashToken(token);
  const result = await prisma.puestitoSession.updateMany({
    where: { token: tokenHash, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  return result.count > 0;
}

/** Rota refresh token: revoca el actual y crea uno nuevo */
export async function rotateMobileRefreshToken(token: string): Promise<{ token: string; expiresAt: Date; userId: string } | null> {
  const tokenHash = await hashToken(token);
  const session = await prisma.puestitoSession.findUnique({
    where: { token: tokenHash },
    include: { user: { select: { id: true, isActive: true } } },
  });

  if (!session || !session.user.isActive || session.expiresAt < new Date() || session.revokedAt) {
    return null;
  }

  // Revocar el actual
  await prisma.puestitoSession.update({
    where: { id: session.id },
    data: { revokedAt: new Date() },
  });

  // Crear nuevo
  const rotated = await createMobileRefreshToken(session.userId);
  return { ...rotated, userId: session.userId };
}

/** Hash del token para almacenamiento seguro */
async function hashToken(token: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(token);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  return Buffer.from(hashBuffer).toString("base64url");
}

/** Obtiene principal completo desde userId (para /me endpoint) */
export async function getMobilePrincipal(userId: string): Promise<PuestitoPrincipal | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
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