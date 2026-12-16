/**
 * Conecta el bot con el sitio ya desplegado: webhook, menú de comandos y descripción.
 *   npm run telegram:setup -- https://tu-dominio
 * Lee TELEGRAM_BOT_TOKEN y TELEGRAM_WEBHOOK_SECRET de .env.local (los mismos que en Vercel).
 */
const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_WEBHOOK_SECRET: secret } = process.env;
const site = process.argv[2]?.replace(/\/+$/, "");

function stop(message) {
  console.error(message);
  process.exit(1);
}
if (!token || !secret) stop("Faltan TELEGRAM_BOT_TOKEN o TELEGRAM_WEBHOOK_SECRET en .env.local.");
if (!/^https:\/\/[^/]+$/.test(site ?? "")) stop("Uso: npm run telegram:setup -- https://tu-dominio");

async function tg(method, body = {}) {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => stop("No hubo respuesta de Telegram.")); // sin el error original: trae el token en la URL
  const json = await res.json();
  if (!json.ok) stop(`Telegram rechazó ${method}: ${json.description}`);
  return json.result;
}

const url = `${site}/api/webhooks/telegram`;
// Antes de cambiar nada: ¿el sitio ya tiene el mismo secreto? (un update vacío no hace nada)
const probe = await fetch(url, {
  method: "POST",
  headers: { "Content-Type": "application/json", "x-telegram-bot-api-secret-token": secret },
  body: JSON.stringify({ update_id: 0 }),
}).catch(() => stop(`No se pudo abrir ${url}`));
if (!probe.ok) stop(`El sitio respondió ${probe.status}. Revisa que TELEGRAM_WEBHOOK_SECRET en Vercel sea igual al de .env.local y vuelve a desplegar.`);

await tg("setWebhook", { url, secret_token: secret, allowed_updates: ["message"] });
await tg("setMyCommands", {
  commands: [
    ["ventas", "Ventas de hoy"],
    ["caja", "Estado de tu caja"],
    ["inventario", "Productos por acabarse"],
    ["productos", "Tu catálogo y lo más vendido"],
    ["ganancias", "Ingresos estimados de hoy"],
    ["reporte", "Tu corte del día"],
    ["pagos", "Últimos pagos recibidos"],
    ["ayuda", "Ver todos los comandos"],
  ].map(([command, description]) => ({ command, description })),
});
await tg("setMyShortDescription", { short_description: "El poder de tu negocio, a tu alcance. 📱" });
const me = await tg("getMe");
const info = await tg("getWebhookInfo");
console.log(`Listo: @${me.username} conectado a ${info.url}`);
