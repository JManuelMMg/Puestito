export type ChatContext = "storefront" | "seller" | "admin";

export interface ChatAction {
  label: string;
  href: string;
}

export interface ChatReply {
  reply: string;
  suggestions?: string[];
  actions?: ChatAction[];
}

export interface ChatRequest {
  message: string;
  context: ChatContext;
  marketId?: string;
}
