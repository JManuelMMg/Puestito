import { prisma } from "@/lib/prisma";
import { sendTelegramMessage } from "@/modules/telegram/client";
import { fmtMXN } from "@/lib/format";
import { commandFor, escapeHtml } from "@/lib/telegram-text";
import { principalFromUser, scopeFromPrincipal, scopeWhere } from "@/lib/authz";
import { startOfTodayMx } from "@/lib/mx-day";

/**
 * Handler del bot de Telegram de Puestito.
 * Comandos: /ventas /caja /inventario /productos /ganancias /reporte /pagos /ayuda
 * Vínculo: /start <codigo> generado desde /puesto/ajustes.
 */

interface TgMessage {
  message_id: number;
  text?: string;
  chat: { id: number; type?: string };
  from?: { id: number; username?: string; first_name?: string };
}

interface TgUpdate {
  update_id: number;
  message?: TgMessage;
}

const HELP = [
  "<b>Puestito Bot</b> — comandos disponibles:",
  "",
  "/ventas — ventas de hoy",
  "/caja — estado de caja",
  "/inventario — existencias bajas",
  "/productos — resumen de catálogo",
  "/ganancias — ingresos estimados de hoy",
  "/reporte — resumen diario completo",
  "/pagos — últimos pagos recibidos",
  "/ayuda — esta ayuda",
  "",
  "También puedes escribirlo normal: «ventas», «¿cómo va la caja?»",
].join("\n");

/** Puestos que la persona puede ver: los suyos, o los de sus mercados si es administrador (mismo alcance que la web). */
async function stallIdsForUser(userId: string): Promise<string[]> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { roles: true, memberships: true, marketMemberships: true, stallMemberships: true },
  });
  if (!user?.isActive) return [];
  const [stalls, merchant] = await Promise.all([
    prisma.stall.findMany({ where: scopeWhere(scopeFromPrincipal(principalFromUser(user)), {}, { stall: "id" }), select: { id: true } }),
    prisma.merchant.findUnique({ where: { userId }, select: { stallId: true } }),
  ]);
  const ids = new Set(stalls.map((s) => s.id));
  if (merchant) ids.add(merchant.stallId);
  return [...ids];
}

const HOW_TO_LINK =
  "Para vincular tu cuenta entra a Puestito y toca «Vincular mi Telegram»: vendedores en Ajustes, administradores en el Panel.";

async function cmdVentas(stallIds: string[]) {
  const sales = await prisma.sale.findMany({
    where: { stallId: { in: stallIds }, status: "PAID", createdAt: { gte: startOfTodayMx() } },
    select: { total: true, status: true },
  });
  const total = sales.reduce((a, s) => a + Number(s.total), 0);
  return `📊 <b>Ventas de hoy</b>\n\nOperaciones: <b>${sales.length}</b>\nTotal vendido: <b>${fmtMXN(total)}</b>`;
}

async function cmdCaja(stallIds: string[]) {
  const sessions = await prisma.cashSession.findMany({
    where: { stallId: { in: stallIds }, status: "OPEN" },
    include: { cashRegister: { select: { name: true } } },
    orderBy: { openedAt: "desc" },
    take: 1,
  });
  if (!sessions.length) return "💵 No tienes una caja abierta. Ábrela desde el panel de Puestito.";
  const s = sessions[0];
  const todayCash = await prisma.cashMovement.aggregate({
    where: { cashSessionId: s.id, createdAt: { gte: startOfTodayMx() } },
    _sum: { amount: true },
  });
  return `💵 <b>Caja abierta</b> — ${escapeHtml(s.cashRegister.name)}\n\nApertura: ${fmtMXN(s.openingFloat)}\nMovimientos hoy: ${fmtMXN(todayCash._sum.amount ?? 0)}`;
}

async function cmdInventario(stallIds: string[]) {
  const products = await prisma.product.findMany({
    where: { stallId: { in: stallIds }, status: "ACTIVE", trackStock: true },
    include: { inventory: { select: { quantity: true } }, stall: { select: { number: true } } },
    take: 200,
  });
  const low = products.filter((p) => {
    const q = Number(p.inventory?.quantity ?? 0);
    return q <= 0 || (p.stockMin != null && q <= Number(p.stockMin));
  });
  if (!low.length) return "📦 Inventario en orden — ningún producto bajo mínimo.";
  const lines = low.slice(0, 10).map((p) => {
    const q = Number(p.inventory?.quantity ?? 0);
    return `• ${escapeHtml(p.name)} (P${escapeHtml(p.stall.number)}) — <b>${q <= 0 ? "AGOTADO" : `quedan ${q}`}</b>`;
  });
  return `📦 <b>Inventario bajo</b> (${low.length})\n\n${lines.join("\n")}`;
}

async function cmdProductos(stallIds: string[]) {
  const [count, top] = await Promise.all([
    prisma.product.count({ where: { stallId: { in: stallIds }, status: "ACTIVE" } }),
    prisma.saleItem.groupBy({
      by: ["name"],
      where: { sale: { stallId: { in: stallIds }, status: "PAID", createdAt: { gte: startOfTodayMx() } } },
      _sum: { quantity: true },
      orderBy: { _sum: { quantity: "desc" } },
      take: 5,
    }),
  ]);
  const topText = top.length
    ? "\n\n🏆 Más vendidos hoy:\n" + top.map((t, i) => `${i + 1}. ${escapeHtml(t.name)} (${Number(t._sum.quantity ?? 0)})`).join("\n")
    : "";
  return `🛍 <b>Catálogo</b>\n\nProductos activos: <b>${count}</b>${topText}`;
}

async function cmdGanancias(stallIds: string[]) {
  const today = await prisma.sale.aggregate({
    where: { stallId: { in: stallIds }, status: "PAID", createdAt: { gte: startOfTodayMx() } },
    _sum: { total: true },
  });
  const expenses = await prisma.cashMovement.aggregate({
    where: {
      cashSession: { stallId: { in: stallIds } },
      type: { in: ["CASH_OUT"] },
      createdAt: { gte: startOfTodayMx() },
    },
    _sum: { amount: true },
  });
  const ingresos = Number(today._sum.total ?? 0);
  const gastos = Number(expenses._sum.amount ?? 0);
  return `💰 <b>Ingresos estimados de hoy</b>\n\nVentas: ${fmtMXN(ingresos)}\nGastos registrados: ${fmtMXN(gastos)}\nNeto estimado: <b>${fmtMXN(ingresos - gastos)}</b>\n\n<i>Estimado: no incluye costos de mercancía ni devoluciones.</i>`;
}

async function cmdReporte(stallIds: string[]) {
  const [ventas, codi, efectivo] = await Promise.all([
    prisma.sale.aggregate({
      where: { stallId: { in: stallIds }, status: "PAID", createdAt: { gte: startOfTodayMx() } },
      _sum: { total: true }, _count: true,
    }),
    prisma.payment.aggregate({
      where: { stallId: { in: stallIds }, method: "CODI", status: "CONFIRMED", createdAt: { gte: startOfTodayMx() } },
      _sum: { amount: true }, _count: true,
    }),
    prisma.payment.aggregate({
      where: { stallId: { in: stallIds }, method: "CASH", status: "CONFIRMED", createdAt: { gte: startOfTodayMx() } },
      _sum: { amount: true }, _count: true,
    }),
  ]);
  const total = Number(ventas._sum.total ?? 0);
  return [
    "📋 <b>Tu corte del día — Puestito</b>",
    "",
    `Total vendido: <b>${fmtMXN(total)}</b>`,
    `Operaciones: ${ventas._count}`,
    "",
    `CoDi: ${fmtMXN(codi._sum.amount ?? 0)} (${codi._count} ops)`,
    `Efectivo: ${fmtMXN(efectivo._sum.amount ?? 0)} (${efectivo._count} ops)`,
    "",
    "Generado por Puestito",
  ].join("\n");
}

async function cmdPagos(stallIds: string[]) {
  const payments = await prisma.payment.findMany({
    where: { stallId: { in: stallIds }, status: "CONFIRMED" },
    orderBy: { paidAt: "desc" },
    take: 5,
    include: { stall: { select: { number: true } } },
  });
  if (!payments.length) return "💳 Aún no hay pagos registrados.";
  const lines = payments.map((p) => {
    const when = p.paidAt ? p.paidAt.toLocaleString("es-MX", { timeZone: "America/Mexico_City" }) : "—";
    const method = p.method === "CODI" ? "CoDi" : p.method === "CASH" ? "Efectivo" : p.method;
    return `• ${fmtMXN(p.amount)} · ${method} · P${escapeHtml(p.stall.number)} · ${when}`;
  });
  return `💳 <b>Últimos pagos</b>\n\n${lines.join("\n")}`;
}

/** Corte del día para quien vinculó su Telegram y vendió algo hoy (lo llama el cron de la noche). */
export async function sendDailyReports(): Promise<{ sent: number; failed: number; withoutSales: number }> {
  const users = await prisma.user.findMany({ where: { telegramChatId: { not: null }, isActive: true }, select: { id: true, telegramChatId: true } });
  const r = { sent: 0, failed: 0, withoutSales: 0 };
  for (const u of users) {
    try {
      const stallIds = await stallIdsForUser(u.id);
      const sales = stallIds.length
        ? await prisma.sale.count({ where: { stallId: { in: stallIds }, status: "PAID", createdAt: { gte: startOfTodayMx() } } })
        : 0;
      if (!sales) r.withoutSales++;
      else if (u.telegramChatId && (await sendTelegramMessage(u.telegramChatId, await cmdReporte(stallIds)))) r.sent++;
      else r.failed++;
    } catch {
      r.failed++; // uno que falla no deja a los demás sin su corte
    }
  }
  return r;
}

const COMMANDS: Record<string, (ids: string[]) => Promise<string>> = {
  "/ventas": cmdVentas,
  "/caja": cmdCaja,
  "/inventario": cmdInventario,
  "/productos": cmdProductos,
  "/ganancias": cmdGanancias,
  "/reporte": cmdReporte,
  "/pagos": cmdPagos,
};

export async function handleTelegramUpdate(update: TgUpdate) {
  const msg = update.message;
  if (!msg?.text) return;
  const chatId = msg.chat.id;
  // Solo chats privados: en un grupo, las ventas del puesto las vería todo el grupo.
  if (msg.chat.type && msg.chat.type !== "private") {
    await sendTelegramMessage(chatId, "Por seguridad solo respondo en chat privado. Escríbeme directo 🙂");
    return;
  }
  const text = msg.text.trim();

  // Vínculo de cuenta: /start <codigo>
  const code = /^\/start\s+(\S+)/.exec(text)?.[1];
  if (code) {
    const user = await prisma.user.findFirst({
      where: { telegramLinkCode: code, telegramLinkExpires: { gt: new Date() }, isActive: true },
    });
    if (!user) {
      await sendTelegramMessage(chatId, `❌ Ese enlace ya venció o ya se usó. ${HOW_TO_LINK}`);
      return;
    }
    await prisma.$transaction([
      // Un chat sigue a una sola cuenta: si estaba con otra, se cambia a esta.
      prisma.user.updateMany({ where: { telegramChatId: String(chatId), id: { not: user.id } }, data: { telegramChatId: null } }),
      prisma.user.update({
        where: { id: user.id },
        data: { telegramChatId: String(chatId), telegramLinkCode: null, telegramLinkExpires: null },
      }),
    ]);
    await sendTelegramMessage(chatId, `✅ Cuenta vinculada, ${escapeHtml(user.name)}. Prueba escribiendo «ventas», o /ayuda para ver todo lo que puedo hacer.`);
    return;
  }

  // Resto de comandos requieren usuario vinculado
  const command = commandFor(text);
  const user = await prisma.user.findFirst({ where: { telegramChatId: String(chatId), isActive: true } });
  if (!user) {
    await sendTelegramMessage(chatId, `Hola 👋 Todavía no sé quién eres. ${HOW_TO_LINK}`);
    return;
  }

  if (command === "/ayuda") {
    await sendTelegramMessage(chatId, HELP);
    return;
  }

  const handler = COMMANDS[command];
  if (!handler) {
    await sendTelegramMessage(chatId, `No te entendí 🙈\n\n${HELP}`);
    return;
  }

  const stallIds = await stallIdsForUser(user.id);
  if (!stallIds.length) {
    await sendTelegramMessage(chatId, "Tu cuenta no tiene puestos ni mercados asignados. Contacta a tu administrador.");
    return;
  }

  try {
    const reply = await handler(stallIds);
    await sendTelegramMessage(chatId, reply);
  } catch (e) {
    console.error("[telegram] falló", command, e instanceof Error ? e.message : e);
    await sendTelegramMessage(chatId, "⚠️ No pude consultar esa información. Intenta de nuevo.");
  }
}
