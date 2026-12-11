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
}

export interface ChatRequest {
  message: string;
  context: ChatContext;
  marketId?: string;
}
