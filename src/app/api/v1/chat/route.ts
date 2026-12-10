import { NextRequest } from "next/server";
import { z } from "zod";
import { ok, fail, parseBody, requirePrincipalFromRequest } from "@/lib/api";
import { verifyCsrf } from "@/lib/security";
import { prisma } from "@/lib/prisma";
import { handleChatRules } from "@/modules/chat/intents";
import { askLlm, llmConfigured } from "@/modules/chat/llm";
import { fmtMXN } from "@/lib/format";
import type { ChatContext, ChatReply } from "@/modules/chat/types";

export const dynamic = "force-dynamic";

const chatSchema = z.object({
  message: z.string().min(1).max(500),
  context: z.enum(["storefront", "seller", "admin"]),
  marketId: z.string().max(64).optional(),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(1000),
      }),
    )
    .max(10)
    .optional(),
});

// Rate limit por IP (en memoria; el proxy.ts ya limita /api en general)
const chatHits = new Map<string, { count: number; reset: number }>();
const CHAT_LIMIT = 25; // mensajes por minuto
const CHAT_WINDOW = 60_000;

function chatRateLimit(ip: string): boolean {
  const now = Date.now();
  const rec = chatHits.get(ip);
  if (!rec || now > rec.reset) {
    chatHits.set(ip, { count: 1, reset: now + CHAT_WINDOW });
    return true;
  }
  if (rec.count >= CHAT_LIMIT) return false;
  rec.count++;
  return true;
}

const ADMIN_ROLES = ["SUPER_ADMIN", "ORGANIZATION_ADMIN", "MARKET_ADMIN", "MARKET_SUPERVISOR", "ANALYST"];

async function sellerStallIds(userId: string): Promise<string[]> {
  const [memberships, merchant] = await Promise.all([
    prisma.stallMember.findMany({ where: { userId }, select: { stallId: true } }),
    prisma.merchant.findUnique({ where: { userId }, select: { stallId: true } }),
  ]);
  const ids = new Set(memberships.map((m) => m.stallId));
  if (merchant) ids.add(merchant.stallId);
  return [...ids];
}

function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

async function sellerDataContext(stallIds: string[]): Promise<string> {
  const [sales, pending, low] = await Promise.all([
    prisma.sale.aggregate({
      where: { stallId: { in: stallIds }, status: "PAID", createdAt: { gte: startOfToday() } },
      _sum: { total: true }, _count: true,
    }),
    prisma.marketplaceOrder.count({ where: { stallId: { in: stallIds }, status: "PENDING" } }),
    prisma.product.count({
      where: { stallId: { in: stallIds }, status: "ACTIVE", trackStock: true, stockMin: { not: null } },
    }),
  ]);
  return [
    `Puestos del usuario: ${stallIds.length}`,
    `Ventas de hoy: ${fmtMXN(sales._sum.total ?? 0)} en ${sales._count} operaciones`,
    `Pedidos del marketplace pendientes: ${pending}`,
    `Productos con control de stock mínimo: ${low}`,
  ].join("\n");
}

async function adminDataContext(): Promise<string> {
  const today = startOfToday();
  const [markets, stalls, sales] = await Promise.all([
    prisma.market.count({ where: { status: "ACTIVE" } }),
    prisma.stall.count({ where: { status: "ACTIVE" } }),
    prisma.sale.aggregate({ where: { status: "PAID", createdAt: { gte: today } }, _sum: { total: true }, _count: true }),
  ]);
  return [
    `Mercados activos: ${markets}`,
    `Puestos activos: ${stalls}`,
    `Ventas de hoy: ${fmtMXN(sales._sum.total ?? 0)} en ${sales._count} operaciones`,
  ].join("\n");
}

async function storefrontDataContext(): Promise<string> {
  const [markets, top] = await Promise.all([
    prisma.market.findMany({
      where: { status: "ACTIVE" },
      select: { name: true },
      orderBy: { name: "asc" },
      take: 8,
    }),
    prisma.product.findMany({
      where: { status: "ACTIVE", stall: { status: "ACTIVE", market: { status: "ACTIVE" } } },
      select: { name: true, price: true, promoPrice: true },
      orderBy: { createdAt: "desc" },
      take: 8,
    }),
  ]);
  const topTxt = top.map((p) => `${p.name} (${fmtMXN(p.promoPrice ?? p.price)})`).join(", ");
  return [
    `Mercados activos: ${markets.map((m) => m.name).join(", ") || "ninguno"}`,
    `Productos recientes: ${topTxt || "ninguno"}`,
  ].join("\n");
}

const FALLBACKS: Record<ChatContext, ChatReply> = {
  storefront: {
    reply: "Hmm, no estoy seguro de cómo ayudarte con eso. Puedo buscar productos, mostrar promociones, horarios y cómo llegar a los mercados.\n\nPrueba con: *\"¿dónde hay aguacate?\"* o *\"¿qué promociones hay?\"*",
    suggestions: ["Buscar aguacate", "¿Qué promociones hay?", "¿Qué mercados hay?", "¿A qué hora abren?"],
  },
  seller: {
    reply: "No entendí del todo. Puedo decirte tus ventas de hoy, inventario bajo, estado de caja, pedidos pendientes y lo que más se vende.\n\nEjemplos: *\"¿cuánto vendí hoy?\"*, *\"¿qué se me está acabando?\"*, *\"¿cómo va mi caja?\"*",
    suggestions: ["¿Cuánto vendí hoy?", "¿Qué se me está acabando?", "¿Cómo va mi caja?", "¿Tengo pedidos nuevos?"],
  },
  admin: {
    reply: "No entendí del todo. Puedo darte el resumen general, mercados, puestos y ventas.\n\nEjemplos: *\"resumen general\"*, *\"¿qué mercados hay?\"*, *\"¿cuánto se vendió hoy?\"*",
    suggestions: ["Resumen general", "¿Qué mercados hay?", "¿Cuánto se vendió hoy?"],
  },
};

/**
 * POST /api/v1/chat — chatbot híbrido de Puestito.
 * Reglas con datos reales primero; NVIDIA NIM (LLM) como fallback.
 */
export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  if (!chatRateLimit(ip)) {
    return fail("Demasiados mensajes. Espera un momento e intenta de nuevo.", 429);
  }

  const { data, error } = await parseBody(req, chatSchema);
  if (error) return error;

  const context: ChatContext = data.context;
  const message = data.message.trim();
  const history = data.history ?? [];

  let principal = null;
  let stallIds: string[] | null = null;
  let dataContext = "";

  if (context === "storefront") {
    // Público: solo datos públicos de la plataforma.
    dataContext = await storefrontDataContext();
  } else {
    const auth = await requirePrincipalFromRequest(req);
    if ("response" in auth) return auth.response;
    principal = auth.principal;

    // Endpoints autenticados de escritura exigen CSRF; el chat es lectura
    // pero usa la sesión, así que lo exigimos por consistencia.
    const csrfError = verifyCsrf(req, principal.userId);
    if (csrfError) return csrfError;

    if (context === "seller") {
      stallIds = await sellerStallIds(principal.userId);
      if (!stallIds.length) {
        return ok({
          reply: "Tu cuenta no tiene puestos asignados. Pide a tu administrador que te asigne uno.",
          suggestions: ["Ayuda"],
        } satisfies ChatReply);
      }
      dataContext = await sellerDataContext(stallIds);
    } else {
      // admin: requiere rol de staff
      const roles = principal.roles ?? [];
      if (!roles.some((r) => ADMIN_ROLES.includes(r))) {
        return fail("Permiso insuficiente", 403);
      }
      dataContext = await adminDataContext();
    }
  }

  // 1) Reglas con datos reales
  const ruleReply = await handleChatRules(message, context, data.marketId, stallIds);
  if (ruleReply) return ok(ruleReply);

  // 2) LLM (NVIDIA NIM) como fallback
  if (llmConfigured()) {
    const llmText = await askLlm(context, message, history, dataContext);
    if (llmText) {
      return ok({
        reply: llmText,
        suggestions: FALLBACKS[context].suggestions,
      } satisfies ChatReply);
    }
  }

  // 3) Fallback genérico
  return ok(FALLBACKS[context]);
}
