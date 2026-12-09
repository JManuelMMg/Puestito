/**
 * Wrapper de fetch para el cliente Puestito.
 * Adjunta automáticamente el token CSRF (x-csrf-token) en requests de
 * escritura contra /api/v1, que lo exigen vía verifyCsrf.
 *
 * Uso: reemplazar `fetch(` por `apiFetch(` en componentes cliente.
 */

let cachedToken: string | null = null;
let pendingToken: Promise<string | null> | null = null;

async function getCsrfToken(): Promise<string | null> {
  if (cachedToken) return cachedToken;
  if (!pendingToken) {
    pendingToken = fetch("/api/v1/csrf")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j?.ok && typeof j.data?.token === "string") {
          cachedToken = j.data.token;
        }
        return cachedToken;
      })
      .catch(() => null)
      .finally(() => {
        pendingToken = null;
      });
  }
  return pendingToken;
}

function isWrite(method: string): boolean {
  return !["GET", "HEAD", "OPTIONS"].includes(method.toUpperCase());
}

async function doFetch(input: string, init: RequestInit, withCsrf: boolean): Promise<Response> {
  const headers = new Headers(init.headers);
  if (withCsrf && !headers.has("x-csrf-token")) {
    const token = await getCsrfToken();
    if (token) headers.set("x-csrf-token", token);
  }
  return fetch(input, { ...init, headers });
}

export async function apiFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const method = (init.method ?? "GET").toUpperCase();
  if (!isWrite(method)) return doFetch(input, init, false);

  let res = await doFetch(input, init, true);
  // Si el token estaba vencido/inválido, renovar y reintentar una vez.
  if (res.status === 403) {
    cachedToken = null;
    res = await doFetch(input, init, true);
  }
  return res;
}
