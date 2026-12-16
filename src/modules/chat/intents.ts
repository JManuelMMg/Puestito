import { prisma } from "@/lib/prisma";
import type { ChatReply } from "@/modules/chat/types";
import { inAppDirectionsHref } from "@/lib/directions";

/**
 * Motor de reglas del chatbot Puestito.
 * Cada handler devuelve un ChatReply si reconoce la intención, o null
 * para que el route intente el LLM (NVIDIA NIM) como fallback.
 */

export function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9ñ\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const UNIT_LABEL: Record<string, string> = {
  PIECE: "pza",
  KILOGRAM: "kg",
  GRAM: "g",
  LITER: "lt",
  PACKAGE: "paq",
  BOX: "caja",
  DOZEN: "doc",
};

function money(n: unknown): string {
  const v = Number(n ?? 0);
  return `$${v.toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} MXN`;
}

// ─── Utilidades compartidas ────────────────────────────────────────

export async function searchProducts(query: string, marketId?: string, take = 5) {
  return prisma.product.findMany({
    where: {
      status: "ACTIVE",
      name: { contains: query, mode: "insensitive" },
      stall: {
        status: "ACTIVE",
        market: { status: "ACTIVE", ...(marketId ? { id: marketId } : {}) },
      },
    },
    include: {
      stall: {
        select: {
          id: true, number: true, name: true, promotion: true, zone: true,
          market: { select: { id: true, name: true, address: true } },
        },
      },
    },
    orderBy: [{ promoPrice: "asc" }, { price: "asc" }, { name: "asc" }],
    take,
  });
}

export function formatProductResult(p: {
  name: string; price: unknown; promoPrice: unknown; unit: string;
  stall: { number: string; name: string; zone: string | null; market: { id: string; name: string } };
}, idx: number): string {
  const price = Number(p.price);
  const promo = p.promoPrice != null && Number(p.promoPrice) < price ? Number(p.promoPrice) : null;
  const unit = UNIT_LABEL[p.unit] ?? p.unit.toLowerCase();
  const priceTxt = promo != null ? `${money(promo)} ~~${money(price)}~~` : money(price);
  return `${idx + 1}. **${p.name}** — ${priceTxt} / ${unit} · Puesto ${p.stall.number} "${p.stall.name}" (${p.stall.market.name}${p.stall.zone ? `, ${p.stall.zone}` : ""})`;
}

function productActions(products: { stall: { number: string }; stallId: string; name: string }[], marketId?: string) {
  return products.slice(0, 3).map((p) => ({
    label: `Ir al puesto ${p.stall.number}`,
    href: marketId ? `/mercados/${marketId}/puestos/${p.stallId}` : `/mercados`,
  }));
}

// ─── STOREFRONT (público) ───────────────────────────────────────────

const GREETING = /^(hola|buenas|buenos dias|buenas tardes|buenas noches|hey|que tal|que onda|hi|hello)\b/;
const HELP = /\b(ayuda|help|que puedes hacer|como funciona|opciones)\b/;
const PROMO = /\b(promo\w*|promocion\w*|oferta\w*|descuento\w*|rebaja\w*|2x1|barat\w*|barato|barata)\b/;
const MARKET_LIST = /\b(que mercados hay|donde hay mercados|lista de mercados|que mercados)\b/;
const HOURS = /\b(horario|a que hora|cuando abren|cuando abre|abierto)\b/;
const DIRECTIONS = /\b(como llego|como llegar|donde queda|donde esta|ubicacion|direccion|mapa|ruta)\b/;

const STORE_STOPWORDS = new Set([
  "donde", "hay", "tienen", "tiene", "tienes", "busco", "buscar", "busca", "encuentro",
  "encuentras", "venden", "venden", "quiero", "quisiera", "dame", "me", "una", "un",
  "el", "la", "los", "las", "de", "del", "en", "con", "para", "por", "favor",
  "hay", "alguno", "alguna", "cual", "cuales", "que", "quien", "como", "esta",
  "estan", "esta", "estan", "sera", "pueden", "puede", "tienen", "tienen",
]);

export function extractSearchTerm(text: string): string | null {
  const words = text.split(" ").filter((w) => w.length >= 3 && !STORE_STOPWORDS.has(w));
  if (!words.length) return null;
  // Si la pregunta es solo "¿dónde hay aguacate?", quedarse con el sustantivo clave.
  return words.slice(0, 3).join(" ");
}

const PLATFORM_QUESTION = /\b(que es|que son|como funciona|para que sirve|quien eres|quienes son|por que|donde esta la app|como uso|como pago|como vender)\b/;
const THANKS = /\b(gracias|muchas gracias|perfecto|genial|excelente|sale|ok|va|entiendo)\b/;
const COOKING = /\b(receta\w*|cocinar|cocina|preparar|platillo\w*|ingredientes|como se hace|para que sirve|combinar)\b/;

async function storefrontSearch(message: string, normalized: string, marketId?: string): Promise<ChatReply | null> {
  // Preguntas sobre la plataforma (no búsqueda de producto) → las responde el LLM
  if (PLATFORM_QUESTION.test(normalized)) return null;
  // Recetas y cocina → las responde el LLM (recomendaciones abiertas)
  if (COOKING.test(normalized)) return null;
  if (THANKS.test(normalized) && normalized.length < 25) {
    return { reply: "Con gusto. Si necesitas algo más — otro producto, un precio o cómo llegar — aquí estoy. 🛒", suggestions: ["Buscar productos", "¿Qué promociones hay?"] };
  }

  const term = extractSearchTerm(normalized);
  if (!term) return null;
  const productIntent = /\b(donde|hay|busco|buscar|venden|vender|precio|precios|cuanto|cuesta|vale|tienen|encuentro|quiero|quisiera|barato|barata)\b/.test(normalized);
  // Preguntas abiertas y largas ("¿qué puedo cocinar con lo que hay de temporada?")
  // las conversa el LLM, que recibe los resultados de búsqueda como contexto.
  if (!productIntent && normalized.split(" ").length > 4) return null;

  const products = await searchProducts(term, marketId, 5);
  if (!products.length) {
    // Sin resultados: si parece pregunta de producto, responder "no encontré";
    // si no, dejar que el LLM responda (ej. "¿qué es CoDi?").
    if (!productIntent) return null;
    return {
      reply: `No encontré "${term}" en los puestos activos${marketId ? " de este mercado" : ""}. Prueba con otro nombre (ej. "aguacate", "tortillas", "café") o explora los mercados.`,
      suggestions: ["¿Qué promociones hay?", "¿Qué mercados hay?", "¿A qué hora abren?"],
      actions: [{ label: "Buscar en todo Puestito", href: `/mercados/buscar?q=${encodeURIComponent(term)}` }],
    };
  }

  const lines = products.map((p, i) => formatProductResult(p, i));
  const promoNote = products.some((p) => p.stall.promotion)
    ? "\n\nAlgunos puestos tienen promociones activas hoy."
    : "";
  return {
    reply: `Esto encontré para **${term}**:\n\n${lines.join("\n")}${promoNote}\n\nPrecios en MXN. Recoge en el puesto o haz tu pedido en línea.`,
    suggestions: ["¿Hay algo más barato?", "¿Qué promociones hay?", "¿Cómo llego?"],
    actions: productActions(products, products[0]?.stall.market.id),
  };
}

async function handleStorefront(message: string, normalized: string, marketId?: string): Promise<ChatReply | null> {
  if (GREETING.test(normalized)) {
    return {
      reply: "¡Hola! Soy el asistente de Puestito 🛒 Puedo ayudarte a:\n\n• Buscar productos y comparar precios entre puestos\n• Ver promociones del día\n• Saber a qué hora abre un mercado\n• Decirte cómo llegar a un puesto",
      suggestions: ["¿Qué promociones hay?", "¿Qué mercados hay?", "Buscar aguacate"],
    };
  }

  if (HELP.test(normalized)) {
    return {
      reply: "Puedo buscar productos entre todos los puestos, mostrarte precios y promociones, decirte los horarios de los mercados y cómo llegar.\n\nEscribe por ejemplo: *\"¿dónde hay jitomate barato?\"* o *\"¿qué mercados hay?\"*",
      suggestions: ["Buscar aguacate", "¿Qué promociones hay?", "¿Qué mercados hay?"],
    };
  }

  if (MARKET_LIST.test(normalized)) {
    const markets = await prisma.market.findMany({
      where: { status: "ACTIVE" },
      include: { _count: { select: { stalls: true } } },
      orderBy: { name: "asc" },
      take: 10,
    });
    if (!markets.length) {
      return { reply: "Aún no hay mercados registrados en Puestito.", suggestions: ["Buscar productos", "¿Qué promociones hay?"] };
    }
    const lines = markets.map((m) => {
      const active = m._count.stalls;
      return `• **${m.name}** — ${active} puesto${active === 1 ? "" : "s"}${m.address ? ` · ${m.address}` : ""}`;
    });
    return {
      reply: `Estos son los mercados en Puestito:\n\n${lines.join("\n")}`,
      suggestions: ["Buscar productos", "¿Qué promociones hay?", "¿A qué hora abren?"],
      actions: markets.slice(0, 3).map((m) => ({ label: `Ver ${m.name}`, href: `/mercados/${m.id}` })),
    };
  }

  if (HOURS.test(normalized)) {
    const markets = await prisma.market.findMany({
      where: { status: "ACTIVE" },
      select: { id: true, name: true, hours: true },
      take: 5,
    });
    if (!markets.length) return { reply: "No hay mercados activos por ahora." };
    const dayKeys = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
    const todayKey = dayKeys[new Date().getDay()];
    const lines = markets.map((m) => {
      const h = (m.hours as Record<string, { open: string; close: string }> | null)?.[todayKey];
      return h ? `• **${m.name}**: hoy ${h.open} – ${h.close}` : `• **${m.name}**: horario no disponible`;
    });
    return {
      reply: `Horarios de hoy:\n\n${lines.join("\n")}\n\nLos horarios pueden variar en días festivos.`,
      suggestions: ["Buscar productos", "¿Qué mercados hay?", "¿Cómo llego?"],
    };
  }

  if (PROMO.test(normalized)) {
    const [stallPromos, productPromos] = await Promise.all([
      prisma.stall.findMany({
        where: { status: "ACTIVE", promotion: { not: null }, market: { status: "ACTIVE", ...(marketId ? { id: marketId } : {}) } },
        select: { id: true, number: true, name: true, promotion: true, market: { select: { id: true, name: true } } },
        take: 10,
      }),
      prisma.product.findMany({
        where: {
          status: "ACTIVE", promoPrice: { not: null },
          stall: { status: "ACTIVE", market: { status: "ACTIVE", ...(marketId ? { id: marketId } : {}) } },
        },
        include: { stall: { select: { id: true, number: true, name: true, market: { select: { id: true, name: true } } } } },
        take: 10,
      }),
    ]);
    const lines: string[] = [];
    for (const s of stallPromos.slice(0, 5)) {
      lines.push(`• Puesto ${s.number} "${s.name}" (${s.market.name}): **${s.promotion}**`);
    }
    for (const p of productPromos.slice(0, 5)) {
      lines.push(`• ${p.name} en puesto ${p.stall.number} (${p.stall.market.name}): **${money(p.promoPrice)}** (antes ${money(p.price)})`);
    }
    if (!lines.length) {
      return {
        reply: "Hoy no hay promociones registradas. Vuelve mañana o pregunta por un producto específico para ver si tiene precio de oferta.",
        suggestions: ["Buscar aguacate", "¿Qué mercados hay?"],
      };
    }
    return {
      reply: `Promociones de hoy:\n\n${lines.join("\n")}`,
      suggestions: ["Buscar productos", "¿Qué mercados hay?"],
      actions: stallPromos.slice(0, 2).map((s) => ({ label: `Ver puesto ${s.number}`, href: `/mercados/${s.market.id}/puestos/${s.id}` })),
    };
  }

  if (DIRECTIONS.test(normalized)) {
    const markets = await prisma.market.findMany({
      where: { status: "ACTIVE" },
      select: { id: true, name: true, address: true, latitude: true, longitude: true },
      take: 5,
    });
    if (!markets.length) return { reply: "No hay mercados activos por ahora." };
    const lines = markets.map((m) => {
      const hasCoords = m.latitude != null && m.longitude != null;
      return `• **${m.name}** — ${m.address ?? "sin dirección"}${hasCoords || m.address ? " · usa el botón para ver la ruta" : ""}`;
    });
    return {
      reply: `Aquí tienes los mercados y cómo llegar:\n\n${lines.join("\n")}\n\nLa ruta se abre aquí mismo en Puestito, con indicaciones paso a paso.`,
      suggestions: ["Buscar productos", "¿Qué promociones hay?"],
      actions: markets.slice(0, 3).flatMap((m) => {
        const hasCoords = m.latitude != null && m.longitude != null;
        if (!hasCoords && !m.address) return [{ label: `Mapa de ${m.name}`, href: `/mercados/${m.id}/mapa` }];
        return [{
          label: `Cómo llegar a ${m.name}`,
          href: inAppDirectionsHref({
            lat: hasCoords ? Number(m.latitude) : null,
            lng: hasCoords ? Number(m.longitude) : null,
            address: m.address,
            name: m.name,
          }),
        }];
      }),
    };
  }

  // Búsqueda de producto (también cubre "¿cuánto cuesta X?")
  return storefrontSearch(message, normalized, marketId);
}

// ─── SELLER (panel /puesto) ─────────────────────────────────────────

const SELLER_GREETING = /^(hola|buenas|buenos dias|buenas tardes|que tal|hey|hi)\b/;
const SELLER_SALES = /\b(cuanto vendi|ventas de hoy|cuanto llevo|corte de hoy|resumen de hoy|como voy)\b/;
const SELLER_INVENTORY = /\b(inventario\w*|stock\w*|existencia\w*|se me (esta )?acab\w*|se esta(n)? acab\w*|quedan pocas|por agotarse|agotad\w*)\b/;
const SELLER_CASH = /\b(caja|corte|efectivo|fondo)\b/;
const SELLER_ORDERS = /\b(pedido\w*|orden\w*)\b/;
const SELLER_TOP = /\b(que se vende mas|mas vendidos|producto estrella|lo que mas sale)\b/;
const SELLER_CHARGE = /\b(cobrar|registrar venta|nueva venta|como cobro)\b/;
const SELLER_HELP = /\b(ayuda|help|que puedes hacer|opciones)\b/;

function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

async function sellerSales(stallIds: string[]): Promise<ChatReply> {
  const [sales, byMethod] = await Promise.all([
    prisma.sale.aggregate({
      where: { stallId: { in: stallIds }, status: "PAID", createdAt: { gte: startOfToday() } },
      _sum: { total: true }, _count: true,
    }),
    prisma.payment.groupBy({
      by: ["method"],
      where: { stallId: { in: stallIds }, status: "CONFIRMED", createdAt: { gte: startOfToday() } },
      _sum: { amount: true }, _count: true,
    }),
  ]);
  const total = Number(sales._sum.total ?? 0);
  const ops = sales._count;
  const methodLines = byMethod.map((m) => {
    const label = m.method === "CODI" ? "CoDi" : m.method === "CASH" ? "Efectivo" : m.method;
    return `• ${label}: ${money(m._sum.amount ?? 0)} (${m._count} ops)`;
  });
  return {
    reply: `**Tus ventas de hoy**\n\nTotal: **${money(total)}** en ${ops} ${ops === 1 ? "operación" : "operaciones"}${methodLines.length ? `\n\nPor método:\n${methodLines.join("\n")}` : ""}`,
    suggestions: ["¿Qué se me está acabando?", "¿Cómo va mi caja?", "¿Tengo pedidos nuevos?"],
    actions: [{ label: "Ver ventas", href: "/puesto/ventas" }, { label: "Cobrar", href: "/puesto/cobrar" }],
  };
}

async function sellerInventory(stallIds: string[]): Promise<ChatReply> {
  const products = await prisma.product.findMany({
    where: { stallId: { in: stallIds }, status: "ACTIVE", trackStock: true },
    include: { inventory: { select: { quantity: true, reserved: true } }, stall: { select: { number: true } } },
    take: 300,
  });
  const low = products.filter((p) => {
    const q = Number(p.inventory?.quantity ?? 0) - Number(p.inventory?.reserved ?? 0);
    return q <= 0 || (p.stockMin != null && q <= Number(p.stockMin));
  });
  if (!low.length) {
    return { reply: "Tu inventario está en orden — ningún producto está por debajo del mínimo.", suggestions: ["¿Cuánto vendí hoy?", "¿Tengo pedidos nuevos?"] };
  }
  const lines = low.slice(0, 8).map((p) => {
    const q = Number(p.inventory?.quantity ?? 0) - Number(p.inventory?.reserved ?? 0);
    return `• ${p.name} (P${p.stall.number}) — ${q <= 0 ? "**AGOTADO**" : `quedan **${q}**`}`;
  });
  return {
    reply: `**Inventario bajo** (${low.length} producto${low.length === 1 ? "" : "s"}):\n\n${lines.join("\n")}`,
    suggestions: ["¿Cuánto vendí hoy?", "¿Cómo va mi caja?"],
    actions: [{ label: "Ir a inventario", href: "/puesto/inventario" }],
  };
}

async function sellerCash(stallIds: string[]): Promise<ChatReply> {
  const session = await prisma.cashSession.findFirst({
    where: { stallId: { in: stallIds }, status: "OPEN" },
    include: { cashRegister: { select: { name: true } } },
    orderBy: { openedAt: "desc" },
  });
  if (!session) {
    return {
      reply: "No tienes una caja abierta. Ábrela desde el panel para registrar efectivo y hacer tu corte del día.",
      suggestions: ["¿Cuánto vendí hoy?", "¿Tengo pedidos nuevos?"],
      actions: [{ label: "Abrir caja", href: "/puesto/caja" }],
    };
  }
  const movements = await prisma.cashMovement.aggregate({
    where: { cashSessionId: session.id, createdAt: { gte: startOfToday() } },
    _sum: { amount: true },
  });
  return {
    reply: `**Caja abierta** — ${session.cashRegister.name}\n\nFondo inicial: ${money(session.openingFloat)}\nMovimientos de hoy: ${money(movements._sum.amount ?? 0)}\nAbierta desde: ${new Date(session.openedAt).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" })}`,
    suggestions: ["¿Cuánto vendí hoy?", "¿Tengo pedidos nuevos?"],
    actions: [{ label: "Ir a caja", href: "/puesto/caja" }],
  };
}

async function sellerOrders(stallIds: string[]): Promise<ChatReply> {
  const [pending, recent] = await Promise.all([
    prisma.marketplaceOrder.count({ where: { stallId: { in: stallIds }, status: "PENDING" } }),
    prisma.marketplaceOrder.findMany({
      where: { stallId: { in: stallIds }, status: { in: ["PENDING", "CONFIRMED"] } },
      include: { stall: { select: { number: true } }, items: { select: { name: true, quantity: true } } },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
  ]);
  if (!recent.length) {
    return { reply: "No tienes pedidos pendientes. Cuando un cliente pida desde el marketplace, aparecerá aquí.", suggestions: ["¿Cuánto vendí hoy?", "¿Qué se vende más?"] };
  }
  const lines = recent.map((o) => {
    const items = o.items.map((i) => `${Number(i.quantity)} ${i.name}`).join(", ");
    return `• **${o.number}** — ${items} · ${money(o.total)} (P${o.stall.number})`;
  });
  return {
    reply: `**Pedidos por atender** (${pending} nuevo${pending === 1 ? "" : "s"}):\n\n${lines.join("\n")}`,
    suggestions: ["¿Cuánto vendí hoy?", "¿Cómo va mi caja?"],
    actions: [{ label: "Ver pedidos", href: "/puesto/pedidos" }],
  };
}

async function sellerTop(stallIds: string[]): Promise<ChatReply> {
  const top = await prisma.saleItem.groupBy({
    by: ["name"],
    where: { sale: { stallId: { in: stallIds }, status: "PAID", createdAt: { gte: startOfToday() } } },
    _sum: { quantity: true, total: true },
    orderBy: { _sum: { quantity: "desc" } },
    take: 5,
  });
  if (!top.length) {
    return { reply: "Aún no hay ventas hoy, así que no hay productos destacados. ¡Registra tu primera venta!", suggestions: ["¿Cómo cobro?", "¿Cuánto vendí hoy?"] };
  }
  const lines = top.map((t, i) => `${i + 1}. ${t.name} — ${Number(t._sum.quantity ?? 0)} vendidas (${money(t._sum.total ?? 0)})`);
  return {
    reply: `**Lo que más se vende hoy:**\n\n${lines.join("\n")}`,
    suggestions: ["¿Cuánto vendí hoy?", "¿Qué se me está acabando?"],
  };
}

async function handleSeller(normalized: string, stallIds: string[]): Promise<ChatReply | null> {
  if (SELLER_GREETING.test(normalized)) {
    return {
      reply: "¡Hola! Soy tu asistente de Puestito. Puedo decirte cómo van tus ventas, qué se te está acabando, el estado de tu caja y tus pedidos.\n\n¿Qué necesitas?",
      suggestions: ["¿Cuánto vendí hoy?", "¿Qué se me está acabando?", "¿Cómo va mi caja?", "¿Tengo pedidos nuevos?"],
    };
  }
  if (SELLER_HELP.test(normalized)) {
    return {
      reply: "Puedo consultar tus ventas de hoy, inventario bajo, estado de caja, pedidos pendientes y lo que más se vende. También te llevo a la pantalla correcta si me lo pides.\n\nEjemplos: *\"¿cuánto vendí hoy?\"*, *\"¿qué se me está acabando?\"*, *\"¿cómo va mi caja?\"*",
      suggestions: ["¿Cuánto vendí hoy?", "¿Qué se me está acabando?", "¿Cómo cobro?"],
    };
  }
  if (SELLER_SALES.test(normalized)) return sellerSales(stallIds);
  if (SELLER_INVENTORY.test(normalized)) return sellerInventory(stallIds);
  if (SELLER_CASH.test(normalized)) return sellerCash(stallIds);
  if (SELLER_ORDERS.test(normalized)) return sellerOrders(stallIds);
  if (SELLER_TOP.test(normalized)) return sellerTop(stallIds);
  if (SELLER_CHARGE.test(normalized)) {
    return {
      reply: "Para cobrar, ve a la pantalla **Cobrar**: busca el producto, ajústale la cantidad y elige el método de pago (efectivo, CoDi o mixto).",
      suggestions: ["¿Cuánto vendí hoy?", "¿Qué se vende más?"],
      actions: [{ label: "Ir a Cobrar", href: "/puesto/cobrar" }],
    };
  }
  return null;
}

// ─── ADMIN ──────────────────────────────────────────────────────────

const ADMIN_GREETING = /^(hola|buenas|buenos dias|buenas tardes|que tal|hey|hi)\b/;
const ADMIN_SUMMARY = /\b(resumen|como va todo|estado general|dashboard|panorama)\b/;
const ADMIN_MARKETS = /\b(que mercados|cuantos mercados|lista de mercados)\b/;
const ADMIN_STALLS = /\b(puestos|locales|comerciantes)\b/;
const ADMIN_SALES = /\b(ventas|facturacion|ingresos)\b/;
const ADMIN_HELP = /\b(ayuda|help|que puedes hacer|opciones)\b/;

async function adminSummary(): Promise<ChatReply> {
  const today = startOfToday();
  const [markets, activeStalls, pendingStalls, salesToday, ordersPending] = await Promise.all([
    prisma.market.count({ where: { status: "ACTIVE" } }),
    prisma.stall.count({ where: { status: "ACTIVE" } }),
    prisma.stall.count({ where: { status: "PENDING" } }),
    prisma.sale.aggregate({ where: { status: "PAID", createdAt: { gte: today } }, _sum: { total: true }, _count: true }),
    prisma.marketplaceOrder.count({ where: { status: "PENDING" } }),
  ]);
  return {
    reply: `**Resumen general de Puestito**\n\n• Mercados activos: **${markets}**\n• Puestos activos: **${activeStalls}** (${pendingStalls} pendientes)\n• Ventas de hoy: **${money(salesToday._sum.total ?? 0)}** en ${salesToday._count} operaciones\n• Pedidos del marketplace pendientes: **${ordersPending}**`,
    suggestions: ["¿Qué mercados hay?", "¿Cuántos puestos hay?", "¿Cuánto se vendió hoy?"],
    actions: [{ label: "Ir al panel", href: "/admin" }, { label: "Ver mercados", href: "/admin/mercados" }],
  };
}

async function adminMarkets(): Promise<ChatReply> {
  const markets = await prisma.market.findMany({
    where: { status: "ACTIVE" },
    include: { _count: { select: { stalls: true } }, organization: { select: { name: true } } },
    orderBy: { name: "asc" },
    take: 10,
  });
  if (!markets.length) return { reply: "No hay mercados registrados.", actions: [{ label: "Crear mercado", href: "/admin/mercados" }] };
  const lines = markets.map((m) => `• **${m.name}** — ${m._count.stalls} puestos · ${m.organization.name}${m.address ? ` · ${m.address}` : ""}`);
  return {
    reply: `**Mercados activos** (${markets.length}):\n\n${lines.join("\n")}`,
    suggestions: ["¿Cuántos puestos hay?", "Resumen general"],
    actions: markets.slice(0, 3).map((m) => ({ label: `Ver ${m.name}`, href: `/admin/mercados/${m.id}` })),
  };
}

async function adminStalls(): Promise<ChatReply> {
  const [active, pending, suspended] = await Promise.all([
    prisma.stall.count({ where: { status: "ACTIVE" } }),
    prisma.stall.count({ where: { status: "PENDING" } }),
    prisma.stall.count({ where: { status: "SUSPENDED" } }),
  ]);
  return {
    reply: `**Puestos en Puestito**\n\n• Activos: **${active}**\n• Pendientes de aprobación: **${pending}**\n• Suspendidos: **${suspended}**`,
    suggestions: ["Resumen general", "¿Qué mercados hay?"],
    actions: [{ label: "Ver mercados", href: "/admin/mercados" }],
  };
}

async function adminSales(): Promise<ChatReply> {
  const today = startOfToday();
  const [todayAgg, weekAgg] = await Promise.all([
    prisma.sale.aggregate({ where: { status: "PAID", createdAt: { gte: today } }, _sum: { total: true }, _count: true }),
    prisma.sale.aggregate({
      where: { status: "PAID", createdAt: { gte: new Date(Date.now() - 7 * 24 * 3600 * 1000) } },
      _sum: { total: true }, _count: true,
    }),
  ]);
  return {
    reply: `**Ventas**\n\n• Hoy: **${money(todayAgg._sum.total ?? 0)}** en ${todayAgg._count} operaciones\n• Últimos 7 días: **${money(weekAgg._sum.total ?? 0)}** en ${weekAgg._count} operaciones`,
    suggestions: ["Resumen general", "¿Qué mercados hay?"],
    actions: [{ label: "Ver analítica", href: "/admin/analytics" }, { label: "Reportes", href: "/admin/reportes" }],
  };
}

async function handleAdmin(normalized: string): Promise<ChatReply | null> {
  if (ADMIN_GREETING.test(normalized)) {
    return {
      reply: "¡Hola! Soy el asistente de Puestito para administradores. Puedo darte el resumen general, mercados, puestos y ventas.\n\n¿Qué necesitas?",
      suggestions: ["Resumen general", "¿Qué mercados hay?", "¿Cuánto se vendió hoy?"],
    };
  }
  if (ADMIN_HELP.test(normalized)) {
    return {
      reply: "Puedo mostrarte el resumen general de la plataforma, la lista de mercados, el estado de los puestos y las ventas del día o la semana.\n\nEjemplos: *\"resumen general\"*, *\"¿qué mercados hay?\"*, *\"¿cuánto se vendió hoy?\"*",
      suggestions: ["Resumen general", "¿Qué mercados hay?", "¿Cuánto se vendió hoy?"],
    };
  }
  if (ADMIN_SUMMARY.test(normalized)) return adminSummary();
  if (ADMIN_MARKETS.test(normalized)) return adminMarkets();
  if (ADMIN_STALLS.test(normalized)) return adminStalls();
  if (ADMIN_SALES.test(normalized)) return adminSales();
  return null;
}

// ─── Dispatcher ─────────────────────────────────────────────────────

export async function handleChatRules(
  message: string,
  context: "storefront" | "seller" | "admin",
  marketId: string | undefined,
  sellerStallIds: string[] | null,
): Promise<ChatReply | null> {
  const normalized = normalize(message);
  if (normalized.length < 2) return null;

  if (context === "storefront") return handleStorefront(message, normalized, marketId);
  if (context === "seller" && sellerStallIds?.length) return handleSeller(normalized, sellerStallIds);
  if (context === "admin") return handleAdmin(normalized);
  return null;
}

/**
 * En la tienda, aterriza la conversación del LLM con productos reales
 * relacionados con la pregunta del usuario.
 */
export async function groundedContext(
  context: "storefront" | "seller" | "admin",
  message: string,
  dataContext: string,
  marketId?: string,
): Promise<string> {
  if (context !== "storefront") return dataContext;
  const term = extractSearchTerm(normalize(message));
  if (!term) return dataContext;
  const products = await searchProducts(term, marketId, 5).catch(() => []);
  if (!products.length) return dataContext;
  return `${dataContext}\nProductos encontrados para "${term}":\n${products.map(formatProductResult).join("\n")}`;
}
