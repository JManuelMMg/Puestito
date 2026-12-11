import type { ChatAction, ChatContext, ChatReply } from "@/modules/chat/types";

/**
 * Alcance del asistente: el usuario puede pedir lo que quiera dentro de
 * Puestito (preguntar, navegar, que le expliquen una función), pero el
 * asistente NUNCA manda fuera de la app: sin enlaces externos, sin
 * servicios de terceros, solo rutas internas permitidas.
 */

export interface AppPage {
  href: string;
  label: string;
  /** Palabras (ya normalizadas, sin acentos) que identifican la pantalla. */
  keywords: string[];
  description: string;
}

export const APP_PAGES: Record<ChatContext, AppPage[]> = {
  storefront: [
    { href: "/mercados", label: "Mercados", keywords: ["mercados", "inicio", "tianguis"], description: "lista de mercados" },
    { href: "/mercados/buscar", label: "Buscar productos", keywords: ["buscar", "buscador", "busqueda", "productos"], description: "buscador de productos y precios entre puestos" },
    { href: "/puesto/login", label: "Entrar como vendedor", keywords: ["vendedor", "iniciar sesion", "login", "entrar a mi puesto"], description: "acceso para comerciantes" },
    { href: "/puesto/registro", label: "Registrar mi puesto", keywords: ["registro", "registrar mi puesto", "registrar", "registrarme", "crear cuenta", "dar de alta"], description: "alta de un nuevo puesto" },
  ],
  seller: [
    { href: "/puesto", label: "Inicio", keywords: ["inicio", "panel", "dashboard", "resumen"], description: "resumen del puesto" },
    { href: "/puesto/cobrar", label: "Cobrar", keywords: ["cobrar", "cobro", "venta nueva", "nueva venta", "pos", "punto de venta"], description: "punto de venta" },
    { href: "/puesto/ventas", label: "Ventas", keywords: ["ventas", "historial", "tickets", "comprobantes"], description: "historial de ventas" },
    { href: "/puesto/pedidos", label: "Pedidos", keywords: ["pedidos", "ordenes"], description: "pedidos de clientes" },
    { href: "/puesto/clientes", label: "Clientes", keywords: ["clientes", "compradores"], description: "clientes frecuentes" },
    { href: "/puesto/productos", label: "Productos", keywords: ["productos", "catalogo", "precios"], description: "catálogo y precios" },
    { href: "/puesto/inventario", label: "Inventario", keywords: ["inventario", "existencias", "stock", "mermas"], description: "existencias y movimientos" },
    { href: "/puesto/caja", label: "Caja", keywords: ["caja", "corte", "efectivo", "gastos", "retiros"], description: "apertura, movimientos y corte de caja" },
    { href: "/puesto/qr", label: "QR CoDi", keywords: ["qr", "codi", "codigo qr"], description: "QR para cobrar con CoDi" },
    { href: "/puesto/ajustes", label: "Ajustes", keywords: ["ajustes", "configuracion", "cuenta bancaria", "clabe", "voz", "notificaciones", "telegram"], description: "configuración del puesto" },
    { href: "/mercados", label: "Ver mercados", keywords: ["mercados", "marketplace", "tienda publica"], description: "vista pública de mercados" },
  ],
  admin: [
    { href: "/admin", label: "Panel", keywords: ["panel", "inicio", "dashboard", "resumen"], description: "resumen de la plataforma" },
    { href: "/admin/mercados", label: "Mercados", keywords: ["mercados", "puestos", "comerciantes", "zonas"], description: "gestión de mercados y puestos" },
    { href: "/admin/analytics", label: "Analítica", keywords: ["analitica", "estadisticas", "indicadores", "graficas"], description: "indicadores y gráficas" },
    { href: "/admin/reportes", label: "Reportes", keywords: ["reportes", "exportar", "excel", "csv", "pdf"], description: "reportes descargables" },
    { href: "/mercados", label: "Ver mercados públicos", keywords: ["vista publica", "marketplace"], description: "vista pública" },
  ],
};

/** Prefijos internos que el asistente puede enlazar en cada contexto. */
const ALLOWED_PREFIXES: Record<ChatContext, string[]> = {
  storefront: ["/mercados", "/puesto/login", "/puesto/registro"],
  seller: ["/puesto", "/mercados"],
  admin: ["/admin", "/mercados"],
};

export function isInternalHref(href: string, context: ChatContext): boolean {
  if (!href.startsWith("/") || href.startsWith("//") || href.includes("\\")) return false;
  const path = href.split(/[?#]/)[0];
  return ALLOWED_PREFIXES[context].some((p) => path === p || path.startsWith(`${p}/`));
}

const NAV_VERB =
  /\b(llevame|lleva me|ir a|vamos a|abre|abrir|abreme|muestrame|ensename|quiero ver|quiero ir|pasame|mandame|navega|entra a|entrar a|ve a)\b/;

/** "llévame a inventario", "abre la caja" → navegación directa dentro de la app. */
export function navigationIntent(normalized: string, context: ChatContext): ChatReply | null {
  if (!NAV_VERB.test(normalized)) return null;
  let best: { page: AppPage; score: number } | null = null;
  for (const page of APP_PAGES[context]) {
    for (const kw of page.keywords) {
      if (new RegExp(`\\b${kw}\\b`).test(normalized) && (!best || kw.length > best.score)) {
        best = { page, score: kw.length };
      }
    }
  }
  if (!best) return null;
  return {
    reply: `Te llevo a **${best.page.label}** (${best.page.description}).`,
    actions: [{ label: best.page.label, href: best.page.href }],
    navigate: best.page.href,
  };
}

/** Lista de pantallas para el prompt del LLM. */
export function pagesForPrompt(context: ChatContext): string {
  return APP_PAGES[context].map((p) => `- ${p.href} → ${p.label}: ${p.description}`).join("\n");
}

const ACTION_TAG = /\[\[ir:([^\]|]+)\|([^\]]+)\]\]/g;

/** Extrae etiquetas [[ir:/ruta|Etiqueta]] que propone el LLM. */
export function extractActionTags(text: string, context: ChatContext): { text: string; actions: ChatAction[] } {
  const actions: ChatAction[] = [];
  const clean = text.replace(ACTION_TAG, (_m, href: string, label: string) => {
    const h = href.trim();
    if (isInternalHref(h, context) && actions.length < 3) {
      actions.push({ href: h, label: label.trim().slice(0, 40) });
    }
    return "";
  });
  return { text: clean.replace(/[ \t]+\n/g, "\n").trim(), actions };
}

/**
 * Última barrera antes de responder: quita cualquier enlace o URL externa del
 * texto y descarta acciones/navegación que salgan de la app.
 */
export function sanitizeReply(reply: ChatReply, context: ChatContext): ChatReply {
  let text = reply.reply;
  // [texto](url): se conserva el enlace solo si es interno
  text = text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_m, label: string, href: string) =>
    isInternalHref(href.trim(), context) ? `[${label}](${href.trim()})` : label,
  );
  // URLs sueltas, correos y dominios tipo "www.algo.com"
  text = text
    .replace(/\bhttps?:\/\/\S+/gi, "")
    .replace(/\bwww\.\S+/gi, "")
    .replace(/[ \t]{2,}/g, " ")
    .trim();

  const actions = (reply.actions ?? []).filter((a) => isInternalHref(a.href, context));
  const navigate = reply.navigate && isInternalHref(reply.navigate, context) ? reply.navigate : undefined;
  return { ...reply, reply: text, actions: actions.length ? actions : undefined, navigate };
}
