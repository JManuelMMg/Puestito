const TOKEN = () => process.env.TELEGRAM_BOT_TOKEN;

export function telegramConfigured() {
  return Boolean(TOKEN());
}

async function tg<T = unknown>(method: string, body: Record<string, unknown>): Promise<T | null> {
  const token = TOKEN();
  if (!token) return null;
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
    const json = (await res.json()) as { ok: boolean; result?: T; description?: string };
    if (json.ok) return json.result ?? null;
    console.error(`[telegram] ${method} rechazado:`, res.status, json.description ?? "");
    return null;
  } catch (e) {
    // Nunca el error completo: la URL lleva el token del bot.
    console.error(`[telegram] ${method} sin respuesta:`, e instanceof Error ? e.name : "error");
    return null;
  }
}

export async function sendTelegramMessage(chatId: string | number, text: string) {
  return tg("sendMessage", {
    chat_id: chatId,
    text,
    parse_mode: "HTML",
    disable_web_page_preview: true,
  });
}

export async function answerCallbackQuery(callbackQueryId: string, text?: string) {
  return tg("answerCallbackQuery", { callback_query_id: callbackQueryId, text });
}
