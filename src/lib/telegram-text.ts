/** Los mensajes del bot van en HTML: un nombre con "<" o "&" sin escapar hace que Telegram rechace todo el mensaje. */
export const escapeHtml = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Enlace para compartir en Telegram: la persona elige a quién mandarlo. Telegram exige una url; va primero en el mensaje. */
export const telegramShareHref = (url: string, text: string): string =>
  `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
