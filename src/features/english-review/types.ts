export interface ReviewCard {
  id: string;
  chinese: string;
  english: string;
}

export interface Capabilities {
  chat_ready: boolean;
  access_required: boolean;
  import_ready: boolean;
  authenticated?: boolean;
  session_ttl_seconds?: number;
}

export interface ImportJob {
  state: "running" | "complete" | "failed";
  stage?: string;
  messages_in_share?: number;
  already_stored?: number;
  new_messages?: number;
  knowledge_items?: number;
  review_cards?: number;
  error?: string;
}

export interface ChatSource {
  question: string;
  url: string;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  sources?: ChatSource[];
  toolsUsed?: string[];
}
