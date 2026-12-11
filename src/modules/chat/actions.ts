import { prisma } from "@/lib/prisma";
import type { ChatContext, ChatProposalWithSummary, ChatReply } from "@/modules/chat/types";
import { formatQty, isWeighed, lineTotal, roundQty } from "@/lib/units";

/**
 * Acciones de Canelito.
 *
 * Detecta pedidos de acción en español ("agrega 1 kg de jitomate al carrito",
 * "súmale 10 kg de aguacate", "pon el jitomate en $30", "marca el pedido 12
 * como listo", "cóbrame 2 kg de jitomate y un aguacate") y arma una
 * PROPUESTA con datos reales. Aquí nunca se modifica nada: el usuario
 * confirma en el chat y el navegador llama al endpoint de siempre con su
 * sesión, así que aplican los mismos permisos, CSRF y validaciones.
 */

// ─── Texto ─────────────────────────────────────────────────────────

/** Minúsculas y sin acentos, conservando números, punto, coma y "$". */
export function clean(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9ñ$.,\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function money(n: number): string {
  return `$${n.toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

const WORD_NUM: Record<string, number> = {
  un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7,
  ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, quince: 15, veinte: 20,
  treinta: 30, cuarenta: 40, cincuenta: 50, cien: 100,
};

const UNIT_WORDS: [RegExp, string][] = [
  [/^(kg|kgs|kilo|kilos|kilogramo|kilogramos)$/, "KILOGRAM"],
  [/^(g|gr|grs|gramo|gramos)$/, "GRAM"],
  [/^(l|lt|lts|litro|litros)$/, "LITER"],
  [/^(pz|pza|pzas|pieza|piezas)$/, "PIECE"],
  [/^(docena|docenas)$/, "DOZEN"],
  [/^(caja|cajas)$/, "BOX"],
  [/^(paquete|paquetes|paq)$/, "PACKAGE"],
];

function unitOf(word: string | undefined): string | null {
  if (!word) return null;
  for (const [re, u] of UNIT_WORDS) if (re.test(word)) return u;
  return null;
}

interface ParsedItem {
  quantity: number;
  unit: string | null;
  term: string;
}

const FILLER = new Set([
  "de", "del", "el", "la", "los", "las", "al", "a", "mi", "me", "le", "lo", "en",
  "por", "favor", "porfa", "porfavor", "y", "con", "para", "que", "otro", "otra",
  "carrito", "pedido", "inventario", "stock", "existencia", "existencias", "producto",
]);

/**
 * "1 kg de jitomate", "medio kilo de queso", "tres cuartos de jamon",
 * "un aguacate", "2.5 kg de papa", "500 gramos de chile".
 */
export function parseItem(fragment: string): ParsedItem | null {
  const words = fragment.split(" ").filter(Boolean);
  let i = 0;
  let quantity: number | null = null;

  // "de 2 kg…", "el kilo de…": saltar artículos antes de la cantidad
  while (["de", "del", "el", "la", "los", "las"].includes(words[i])) i += 1;
  const num = (w: string | undefined) => (w && /^\d+([.,]\d+)?$/.test(w) ? Number(w.replace(",", ".")) : null);

  if (words[i] === "tres" && words[i + 1] === "cuartos") { quantity = 0.75; i += 2; }
  else if ((words[i] === "un" || words[i] === "1") && words[i + 1] === "cuarto") { quantity = 0.25; i += 2; }
  else if (words[i] === "medio" || words[i] === "media") { quantity = 0.5; i += 1; }
  else if (num(words[i]) != null) { quantity = num(words[i]); i += 1; }
  else if (WORD_NUM[words[i]] != null) { quantity = WORD_NUM[words[i]]; i += 1; }

  let unit = unitOf(words[i]);
  if (unit) i += 1;
  // "kilo y medio"
  if (words[i] === "y" && (words[i + 1] === "medio" || words[i + 1] === "media")) {
    quantity = (quantity ?? 1) + 0.5;
    i += 2;
  }
  // "medio kilo", "un kilo"
  if (!unit && quantity != null) {
    const u = unitOf(words[i]);
    if (u) { unit = u; i += 1; }
  }

  const term = words.slice(i).filter((w) => !FILLER.has(w) && !/^\d/.test(w)).join(" ").trim();
  if (!term) return null;
  return { quantity: quantity ?? 1, unit, term };
}

/** Convierte la cantidad pedida a la unidad en que se vende el producto. */
function toSaleUnit(qty: number, asked: string | null, saleUnit: string): number {
  if (asked === "GRAM" && saleUnit === "KILOGRAM") return roundQty(qty / 1000);
  if (asked === "KILOGRAM" && saleUnit === "GRAM") return roundQty(qty * 1000);
  if (!isWeighed(saleUnit)) return Math.max(1, Math.round(qty));
  return roundQty(qty);
}

// ─── Búsqueda de productos ─────────────────────────────────────────

function stem(w: string): string {
  return w.replace(/(es|s)$/, "");
}

/** Puntaje de coincidencia entre lo que dijo el usuario y el nombre del producto. */
function matchScore(term: string, name: string): number {
  const tWords = clean(term).split(" ").filter((w) => w.length >= 3).map(stem);
  const nWords = clean(name).split(" ").map(stem);
  if (!tWords.length) return 0;
  let score = 0;
  for (const t of tWords) {
    if (nWords.some((n) => n === t)) score += 2;
    else if (nWords.some((n) => n.startsWith(t) || t.startsWith(n))) score += 1;
  }
  return score / tWords.length;
}

interface ProductLite {
  id: string;
  name: string;
  unit: string;
  price: number;
  promoPrice: number | null;
  status: string;
  stallNumber: string;
  stallName: string;
}

function best<T extends { name: string }>(term: string, list: T[]): T | null {
  let top: T | null = null;
  let topScore = 0;
  for (const p of list) {
    const s = matchScore(term, p.name);
    if (s > topScore) { top = p; topScore = s; }
  }
  return topScore >= 1 ? top : null;
}

async function sellerProducts(stallIds: string[]): Promise<ProductLite[]> {
  const rows = await prisma.product.findMany({
    where: { stallId: { in: stallIds }, status: { not: "ARCHIVED" } },
    select: {
      id: true, name: true, unit: true, price: true, promoPrice: true, status: true,
      stall: { select: { number: true, name: true } },
    },
    take: 500,
  });
  return rows.map((p) => ({
    id: p.id, name: p.name, unit: p.unit, price: Number(p.price),
    promoPrice: p.promoPrice != null ? Number(p.promoPrice) : null, status: p.status,
    stallNumber: p.stall.number, stallName: p.stall.name,
  }));
}

async function storefrontProducts(term: string, marketId?: string, stallNumber?: string): Promise<ProductLite[]> {
  const words = clean(term).split(" ").filter((w) => w.length >= 3).map(stem);
  if (!words.length) return [];
  const rows = await prisma.product.findMany({
    where: {
      status: "ACTIVE",
      OR: words.map((w) => ({ name: { contains: w, mode: "insensitive" as const } })),
      stall: {
        status: "ACTIVE",
        ...(stallNumber ? { number: stallNumber } : {}),
        market: { status: "ACTIVE", ...(marketId ? { id: marketId } : {}) },
      },
    },
    select: {
      id: true, name: true, unit: true, price: true, promoPrice: true, status: true,
      stall: { select: { number: true, name: true } },
    },
    orderBy: [{ promoPrice: "asc" }, { price: "asc" }],
    take: 40,
  });
  return rows.map((p) => ({
    id: p.id, name: p.name, unit: p.unit, price: Number(p.price),
    promoPrice: p.promoPrice != null ? Number(p.promoPrice) : null, status: p.status,
    stallNumber: p.stall.number, stallName: p.stall.name,
  }));
}

function effective(p: ProductLite): number {
  return p.promoPrice != null && p.promoPrice < p.price ? p.promoPrice : p.price;
}

function propose(reply: string, proposal: ChatProposalWithSummary): ChatReply {
  return { reply, proposal };
}

function notFound(term: string, where: string): ChatReply {
  return {
    reply: `No encontré **${term}** ${where}. ¿Me lo dices con otro nombre?`,
  };
}

// ─── Comprador: carrito ─────────────────────────────────────────────

const CART_ADD = /\b(agrega\w*|anade\w*|añade\w*|mete\w*|echa\w*|pon\w*)\b.*\b(carrito|pedido|compra)\b|^(agrega\w*|anade\w*|añade\w*|echame|meteme)\b/;
const CART_REMOVE = /\b(quita\w*|saca\w*|elimina\w*|borra\w*)\b.*\b(carrito|pedido|compra)\b/;

function stripVerbs(text: string, verbs: RegExp): string {
  return text
    .replace(verbs, " ")
    .replace(/\b(al|a mi|de mi|del|en mi|en el)?\s*(carrito|pedido|compra)\b/g, " ")
    .replace(/\bdel puesto\s*\w+\b|\ben el puesto\s*\w+\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

async function storefrontAction(text: string, marketId?: string): Promise<ChatReply | null> {
  const stallNumber = /\bpuesto\s*(?:numero|no\.?|#)?\s*(\w+)\b/.exec(text)?.[1];

  if (CART_REMOVE.test(text)) {
    const term = stripVerbs(text, /\b(quita\w*|saca\w*|elimina\w*|borra\w*)\b/g);
    const item = parseItem(term);
    if (!item) return null;
    const product = best(item.term, await storefrontProducts(item.term, marketId, stallNumber));
    if (!product) return notFound(item.term, "en los puestos");
    return propose(`Va, ¿quito **${product.name}** de tu carrito?`, {
      kind: "cart.remove",
      productId: product.id,
      productName: product.name,
      summary: `Quitar ${product.name} del carrito`,
      confirmLabel: "Sí, quitar",
    });
  }

  if (CART_ADD.test(text)) {
    const term = stripVerbs(text, /\b(agrega\w*|anade\w*|añade\w*|mete\w*|echa\w*|pon\w*|quiero)\b/g);
    const item = parseItem(term);
    if (!item) return null;
    const product = best(item.term, await storefrontProducts(item.term, marketId, stallNumber));
    if (!product) return notFound(item.term, stallNumber ? `en el puesto ${stallNumber}` : "en los puestos");
    const qty = toSaleUnit(item.quantity, item.unit, product.unit);
    const price = effective(product);
    const label = `Puesto ${product.stallNumber} · ${product.stallName}`;
    return propose(
      `Encontré **${product.name}** en el ${label} a ${money(price)}${isWeighed(product.unit) ? ` el ${formatQty(1, product.unit).replace(/^1(\.000)? /, "")}` : ""}. ¿Agrego **${formatQty(qty, product.unit)}** (${money(lineTotal(price, qty))}) a tu carrito?`,
      {
        kind: "cart.add",
        productId: product.id,
        productName: product.name,
        stallLabel: label,
        quantity: qty,
        unit: product.unit,
        unitPrice: price,
        summary: `${formatQty(qty, product.unit)} de ${product.name} · ${money(lineTotal(price, qty))}`,
        confirmLabel: "Agregar al carrito",
      },
    );
  }
  return null;
}

// ─── Vendedor: inventario, precios, productos, pedidos, cobro ──────

const PRICE = /\b(pon\w*|cambia\w*|sube\w*|baja\w*|deja\w*|precio)\b.*?(?:\ba\b|\ben\b|\$)\s*\$?\s*(\d+(?:[.,]\d{1,2})?)\s*(?:pesos|mxn)?\s*$/;
const INV_ENTRY = /\b(suma\w*|agrega\w*|anade\w*|añade\w*|entrada|llegaron|llego|surti\w*|resurt\w*|mete\w*)\b/;
const INV_EXIT = /\b(resta\w*|quita\w*|descuenta\w*|salida|merma|tira\w*|se echo|se echaron)\b/;
const INV_CONTEXT = /\b(inventario|stock|existencia\w*|almacen|bodega|llegaron|llego|surti\w*|resurt\w*|merma|se echo|se echaron)\b/;
const DEACTIVATE = /\b(desactiva\w*|oculta\w*|pausa\w*|quita de la venta|ya no vend\w*|marca\w* como agotado)\b/;
const ACTIVATE = /\b(activa\w*|reactiva\w*|vuelve a vender|publica\w*)\b/;
const ORDER = /\bpedido\s*(?:numero|no\.?|#)?\s*(p-?)?\s*(\d{1,8})\b/;
const POS = /^(cobra\w*|vende\w*|haz\w* (?:una )?venta|registra\w* (?:una )?venta)\b/;

const ORDER_STATUS: [RegExp, "CONFIRMED" | "READY" | "COMPLETED" | "REJECTED", string][] = [
  [/\b(listo|lista|preparado)\b/, "READY", "listo para recoger"],
  [/\b(entregado|entregue|entrega\w*|completa\w*|recogi\w*)\b/, "COMPLETED", "entregado"],
  [/\b(rechaza\w*|cancela\w*)\b/, "REJECTED", "rechazado"],
  [/\b(confirma\w*|acepta\w*)\b/, "CONFIRMED", "confirmado"],
];

async function sellerAction(text: string, stallIds: string[]): Promise<ChatReply | null> {
  // Pedidos: "marca el pedido 12 como listo"
  const orderMatch = ORDER.exec(text);
  if (orderMatch) {
    const status = ORDER_STATUS.find(([re]) => re.test(text));
    if (!status) return null;
    const digits = orderMatch[2];
    const order = await prisma.marketplaceOrder.findFirst({
      where: {
        stallId: { in: stallIds },
        OR: [
          { number: `P-${digits.padStart(6, "0")}` },
          { number: { equals: `P-${digits}`, mode: "insensitive" } },
          { number: { equals: digits } },
        ],
      },
      select: { id: true, number: true, status: true, customerName: true, total: true },
    });
    if (!order) return { reply: `No encontré el pedido **${digits}** en tus puestos.` };
    const [, next, label] = status;
    return propose(
      `El pedido **${order.number}**${order.customerName ? ` de ${order.customerName}` : ""} (${money(Number(order.total))}) está como *${order.status.toLowerCase()}*. ¿Lo marco como **${label}**?`,
      {
        kind: "order.status",
        orderId: order.id,
        orderNumber: order.number,
        status: next,
        summary: `Pedido ${order.number} → ${label}`,
        confirmLabel: `Marcar ${label}`,
      },
    );
  }

  // Cobro: "cóbrame 2 kg de jitomate y un aguacate"
  if (POS.test(text)) {
    const body = text.replace(POS, " ").replace(/\b(me|le|nos)\b/g, " ");
    const fragments = body.split(/\s*(?:,|\by\b|\bmas\b)\s*/).map((f) => f.trim()).filter(Boolean);
    const products = await sellerProducts(stallIds);
    const items: { productId: string; name: string; quantity: number; unit: string; price: number }[] = [];
    const missing: string[] = [];
    for (const f of fragments) {
      const item = parseItem(f);
      if (!item) continue;
      const p = best(item.term, products.filter((x) => x.status === "ACTIVE"));
      if (!p) { missing.push(item.term); continue; }
      items.push({ productId: p.id, name: p.name, quantity: toSaleUnit(item.quantity, item.unit, p.unit), unit: p.unit, price: effective(p) });
    }
    if (!items.length) return missing.length ? notFound(missing.join(", "), "en tus productos") : null;
    const total = items.reduce((a, i) => a + lineTotal(i.price, i.quantity), 0);
    const lines = items.map((i) => `• ${formatQty(i.quantity, i.unit)} de ${i.name} — ${money(lineTotal(i.price, i.quantity))}`).join("\n");
    return propose(
      `Armé el ticket:\n${lines}\n\n**Total: ${money(total)}**${missing.length ? `\n\nNo encontré: ${missing.join(", ")}.` : ""}\n\n¿Lo abro en Cobrar? El cobro final lo haces tú.`,
      {
        kind: "pos.prefill",
        items: items.map(({ productId, name, quantity, unit }) => ({ productId, name, quantity, unit })),
        summary: `${items.length} producto${items.length === 1 ? "" : "s"} · ${money(total)}`,
        confirmLabel: "Abrir en Cobrar",
      },
    );
  }

  // Precio: "pon el jitomate en $30", "cambia el precio del aguacate a 45"
  const priceMatch = PRICE.exec(text);
  if (priceMatch) {
    const price = Number(priceMatch[2].replace(",", "."));
    const term = text
      .replace(PRICE, (m) => m.replace(/(?:\ba\b|\ben\b|\$)\s*\$?\s*\d+(?:[.,]\d{1,2})?\s*(?:pesos|mxn)?\s*$/, ""))
      .replace(/\b(pon\w*|cambia\w*|sube\w*|baja\w*|deja\w*|el precio|precio|de|del|el|la|los|las|al|a)\b/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    const p = best(term, await sellerProducts(stallIds));
    if (!p) return notFound(term || "ese producto", "en tus productos");
    return propose(
      `**${p.name}** está a ${money(p.price)}. ¿Lo cambio a **${money(price)}**?`,
      {
        kind: "product.price",
        productId: p.id,
        productName: p.name,
        price,
        previous: p.price,
        summary: `${p.name}: ${money(p.price)} → ${money(price)}`,
        confirmLabel: "Cambiar precio",
      },
    );
  }

  // Activar / desactivar
  const deactivate = DEACTIVATE.test(text);
  if (deactivate || (ACTIVATE.test(text) && !INV_CONTEXT.test(text))) {
    const term = text
      .replace(deactivate ? DEACTIVATE : ACTIVATE, " ")
      .replace(/\b(el|la|los|las|de|del|producto|de nuevo|otra vez)\b/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    const p = best(term, await sellerProducts(stallIds));
    if (!p) return notFound(term || "ese producto", "en tus productos");
    const status = deactivate ? "INACTIVE" : "ACTIVE";
    return propose(
      deactivate
        ? `¿Desactivo **${p.name}**? Ya no aparecerá en el catálogo ni en Cobrar hasta que lo actives.`
        : `¿Activo **${p.name}** para que vuelva a aparecer a la venta?`,
      {
        kind: "product.status",
        productId: p.id,
        productName: p.name,
        status,
        summary: `${p.name} → ${deactivate ? "desactivado" : "activo"}`,
        confirmLabel: deactivate ? "Desactivar" : "Activar",
      },
    );
  }

  // Inventario: "súmale 10 kg de aguacate", "llegaron 20 kilos de papa", "merma de 2 kg de jitomate"
  const entry = INV_ENTRY.test(text) && INV_CONTEXT.test(text);
  const exit = INV_EXIT.test(text) && INV_CONTEXT.test(text);
  if (entry || exit || /^(suma\w*|agrega\w*)\b/.test(text)) {
    const term = text
      .replace(INV_ENTRY, " ")
      .replace(INV_EXIT, " ")
      .replace(/\b(al|a|del|en el|en)\s*(inventario|stock|almacen|bodega)\b/g, " ")
      .replace(/\b(le|me|de merma)\b/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    const item = parseItem(term);
    if (!item) return null;
    const p = best(item.term, await sellerProducts(stallIds));
    if (!p) return notFound(item.term, "en tus productos");
    const qty = toSaleUnit(item.quantity, item.unit, p.unit);
    const type = exit && !entry ? "EXIT" : "ENTRY";
    return propose(
      type === "ENTRY"
        ? `¿Registro una entrada de **${formatQty(qty, p.unit)}** de ${p.name} al inventario?`
        : `¿Registro una salida de **${formatQty(qty, p.unit)}** de ${p.name} del inventario?`,
      {
        kind: "inventory.move",
        productId: p.id,
        productName: p.name,
        type,
        quantity: qty,
        unit: p.unit,
        summary: `${type === "ENTRY" ? "+" : "−"}${formatQty(qty, p.unit)} de ${p.name}`,
        confirmLabel: type === "ENTRY" ? "Registrar entrada" : "Registrar salida",
      },
    );
  }

  return null;
}

/**
 * Detecta una acción en el mensaje. Devuelve una propuesta para confirmar,
 * una respuesta (p. ej. "no encontré…") o null si no es una acción.
 */
export async function detectAction(
  message: string,
  context: ChatContext,
  opts: { marketId?: string; stallIds: string[] | null },
): Promise<ChatReply | null> {
  const text = clean(message);
  if (text.length < 4) return null;
  if (context === "storefront") return storefrontAction(text, opts.marketId);
  if (context === "seller" && opts.stallIds?.length) return sellerAction(text, opts.stallIds);
  return null;
}
