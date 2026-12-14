/**
 * Cliente HTTP para la API de pey (CoDi).
 * Docs: https://docs.pey.mx — OpenAPI en https://docs.pey.mx/openapi.json
 * Autenticación: Bearer token. La API key NUNCA sale del servidor.
 */

const BASE_URL = () =>
  (process.env.PEY_API_BASE_URL ?? "https://api.pey.mx").replace(/\/$/, "");

export class PeyError extends Error {
  constructor(
    message: string,
    public status: number,
    public type?: string,
    public requestId?: string,
  ) {
    super(message);
    this.name = "PeyError";
  }
}

export interface PeyQrCreateInput {
  amount: number; // 0 = monto abierto
  concept?: string; // máx 40 caracteres
  expiration?: number; // 0 = sin expiración; si >0 mínimo 360s
  numRef?: string; // 1-7 dígitos
  generateImage?: boolean;
  bankAccountId?: string; // ULID de cuenta pey con codiStatus ACTIVE
  metadata?: Record<string, string | number | boolean | null>;
}

export interface PeyQrCreated {
  id: string; // IDC asignado por Banxico
  qrString: string;
  qrImage?: string | null; // base64 PNG si generateImage=true
}

export interface PeyBankAccountInput {
  alias: string;
  name: string; // razón social / nombre del titular
  clabe: string; // 18 dígitos, dígito verificador válido
  entity: "PERSON" | "BUSINESS";
  taxId?: string; // RFC 12-13 chars
}

export interface PeyBankAccount {
  id: string; // ULID pey
  codiStatus: "PENDING" | "PROCESSING" | "ACTIVE" | "ERROR";
  errorMessage?: string;
}

export interface PeyTransaction {
  id: string;
  amount?: number;
  concept?: string;
  datePaid?: number;
  numRef?: string;
  [key: string]: unknown;
}

async function request<T>(
  method: "GET" | "POST",
  path: string,
  body?: unknown,
): Promise<T> {
  const apiKey = process.env.PEY_API_KEY;
  if (!apiKey) {
    throw new PeyError("PEY_API_KEY no configurada", 500, "NOT_CONFIGURED");
  }

  const res = await fetch(`${BASE_URL()}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });

  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    /* respuesta no-JSON */
  }

  if (!res.ok) {
    const err = (json as { error?: { message?: string; type?: string; requestId?: string } })
      ?.error;
    throw new PeyError(
      err?.message ?? `PEY ${method} ${path} → HTTP ${res.status}`,
      res.status,
      err?.type,
      err?.requestId,
    );
  }
  return json as T;
}

export const PeyClient = {
  createQr: (input: PeyQrCreateInput) =>
    request<PeyQrCreated>("POST", "/codi/qr", input),

  /** POST /codi/pn — cobro CoDi por notificación al celular (docs: `phoneNumber`, 10 dígitos). */
  createPushNotification: (input: {
    amount: number;
    concept?: string;
    phoneNumber: string;
    expiration?: number;
    numRef?: string;
    bankAccountId?: string;
    metadata?: Record<string, string | number | boolean | null>;
  }) => request<{ transactionId: string; codiId: string }>("POST", "/codi/pn", input),

  registerBankAccount: (input: PeyBankAccountInput) =>
    request<PeyBankAccount>("POST", "/bank-account", input),

  getBankAccount: (id: string) =>
    request<PeyBankAccount & Record<string, unknown>>("GET", `/bank-account/${id}`),

  getTransaction: (id: string) =>
    request<PeyTransaction>("GET", `/transaction/${id}`),

  /** Pagos recibidos por un QR CoDi (más nuevos primero, 20 por página). Sirve para conciliar sin webhook. */
  listQrTransactions: (codiQrId: string, nextToken?: string) =>
    request<{ items: PeyQrTransaction[]; nextToken: string | null }>(
      "GET",
      `/transaction/codi/qr/${encodeURIComponent(codiQrId)}${nextToken ? `?nextToken=${encodeURIComponent(nextToken)}` : ""}`,
    ),
};

export interface PeyQrTransaction {
  id: string;
  status: "PENDING" | "PAID" | string;
  amount: number;
  datePaid?: number;
  metadata?: Record<string, unknown>;
}
