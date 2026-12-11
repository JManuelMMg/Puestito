export type ChatContext = "storefront" | "seller" | "admin";

export interface ChatAction {
  label: string;
  href: string;
}

export interface ChatReply {
  reply: string;
  suggestions?: string[];
  actions?: ChatAction[];
  /** Ruta interna a la que la app navega automáticamente (p. ej. "llévame a caja"). */
  navigate?: string;
  /** Acción que Canelito propone; solo se ejecuta si el usuario la confirma. */
  proposal?: ChatProposalWithSummary;
}

/**
 * Acciones que Canelito puede proponer. El servidor solo las arma con datos
 * reales; el navegador las ejecuta al confirmar, con la sesión del usuario,
 * contra los mismos endpoints que usan los botones de la app.
 */
export type ChatProposal =
  | {
      kind: "cart.add";
      productId: string;
      productName: string;
      stallLabel: string;
      quantity: number;
      unit: string;
      unitPrice: number;
    }
  | { kind: "cart.remove"; productId: string; productName: string }
  | {
      kind: "inventory.move";
      productId: string;
      productName: string;
      type: "ENTRY" | "EXIT";
      quantity: number;
      unit: string;
    }
  | { kind: "product.price"; productId: string; productName: string; price: number; previous: number }
  | { kind: "product.status"; productId: string; productName: string; status: "ACTIVE" | "INACTIVE" }
  | {
      kind: "order.status";
      orderId: string;
      orderNumber: string;
      status: "CONFIRMED" | "READY" | "COMPLETED" | "REJECTED";
    }
  | { kind: "pos.prefill"; items: { productId: string; name: string; quantity: number; unit: string }[] };

export type ChatProposalWithSummary = ChatProposal & {
  /** Texto de confirmación que ve el usuario ("¿Agrego 1 kg de…?"). */
  summary: string;
  /** Etiqueta del botón de confirmar. */
  confirmLabel: string;
};

export interface ChatRequest {
  message: string;
  context: ChatContext;
  marketId?: string;
}
