/** Los mensajes del bot van en HTML: un nombre con "<" o "&" sin escapar hace que Telegram rechace todo el mensaje. */
export const escapeHtml = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Enlace para compartir en Telegram: la persona elige a quién mandarlo. Telegram exige una url; va primero en el mensaje. */
export const telegramShareHref = (url: string, text: string): string =>
  `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;

const WORDS: [RegExp, string][] = [
  [/inventario|existencia|agotad|acab/, "/inventario"],
  [/ganancia|ganad|gane|ingreso|neto/, "/ganancias"],
  [/reporte|corte|resumen/, "/reporte"],
  [/pago|cobro/, "/pagos"],
  [/caja/, "/caja"],
  [/producto|catalogo/, "/productos"],
  [/venta|vendi|vendo/, "/ventas"],
  [/ayuda|help|hola|buen[oa]s|que puedes|que haces|comandos/, "/ayuda"],
];

/** Comando que pide un mensaje: "/ventas", "/ventas@bot" o en palabras ("¿cuánto vendí hoy?"). Vacío si no se entiende. */
export function commandFor(text: string): string {
  const t = text.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (t.startsWith("/")) {
    const c = t.split(/\s+/)[0].split("@")[0];
    return c === "/help" || c === "/start" ? "/ayuda" : c;
  }
  return WORDS.find(([re]) => re.test(t))?.[1] ?? "";
}
