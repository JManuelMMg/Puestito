import { test } from "node:test";
import assert from "node:assert/strict";
import { startOfTodayMx } from "../src/lib/mx-day.ts";
import { commandFor, escapeHtml, telegramShareHref } from "../src/lib/telegram-text.ts";

test("el día empieza a medianoche de México, aunque el servidor ya esté en mañana", () => {
  // 9 p.m. del 15 en México = 03:00 UTC del 16 (hora del corte nocturno)
  assert.equal(startOfTodayMx(new Date("2026-12-16T03:00:00Z")).toISOString(), "2026-12-15T06:00:00.000Z");
  assert.equal(startOfTodayMx(new Date("2026-12-16T05:59:59Z")).toISOString(), "2026-12-15T06:00:00.000Z");
  assert.equal(startOfTodayMx(new Date("2026-12-16T06:00:00Z")).toISOString(), "2026-12-16T06:00:00.000Z");
});

test("nombres con símbolos no rompen los mensajes HTML", () => {
  assert.equal(escapeHtml("Café <1kg> & té"), "Café &lt;1kg&gt; &amp; té");
});

test("el enlace para compartir conserva el ticket completo", () => {
  const u = new URL(telegramShareHref("https://x.mx/c/1?a=b&c=d", "Total: $10 & más\nGracias"));
  assert.equal(u.host + u.pathname, "t.me/share/url");
  assert.equal(u.searchParams.get("url"), "https://x.mx/c/1?a=b&c=d");
  assert.equal(u.searchParams.get("text"), "Total: $10 & más\nGracias");
});

test("el bot entiende comandos y mensajes normales", () => {
  for (const [msg, cmd] of [["/ventas", "/ventas"], ["/Ventas@PuestitoMX_bot hoy", "/ventas"], ["¿Cuánto vendí hoy?", "/ventas"], ["Hola", "/ayuda"], ["Que puedes hacer", "/ayuda"], ["cómo va la caja", "/caja"], ["mi corte del día", "/reporte"], ["catálogo", "/productos"], ["/start", "/ayuda"], ["Chambea we", ""]]) {
    assert.equal(commandFor(msg), cmd, msg);
  }
});
