import { z } from "zod";

/** Eventos de webhook soportados por PEY (docs.pey.mx/docs/category/webhooks). */
export const peyWebhookPayloadSchema = z.object({
  type: z.string(),
  amount: z.number().optional(),
  apiKeyId: z.string().optional(),
  bankAccountId: z.string().optional(),
  codiQrId: z.string().optional(),
  concept: z.string().optional(),
  datePaid: z.number().optional(),
  numRef: z.string().optional(),
  transactionId: z.string().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export type PeyWebhookPayload = z.infer<typeof peyWebhookPayloadSchema>;

export const PAYMENT_RECEIVED_TYPES = new Set([
  "codi.qr.payment_received",
  "codi.pn.payment_received",
]);

export const BANK_ACCOUNT_TYPES = new Set(["bank.account.updated"]);
