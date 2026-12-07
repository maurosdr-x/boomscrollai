import type { ProviderId } from "../types";

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface CompleteOptions {
  system: string;
  messages: ChatMessage[];
  /** ask the provider for a single JSON object as output */
  json?: boolean;
  maxTokens?: number;
  temperature?: number;
}

/**
 * A provider "plugin". Each provider is a plain object implementing this interface,
 * registered in src/lib/llm/index.ts. Adding a provider = adding one file + one registry line.
 * Implementations use fetch() directly (no SDKs) and must never log the API key.
 */
export interface LLMProvider {
  id: ProviderId;
  label: string; // "ChatGPT (OpenAI)", "Claude (Anthropic)", "Gemini (Google)"
  defaultModel: string;
  /** substring/regex hints used to pick a sensible default from listModels() */
  preferredModels: string[];
  /** Validates the key and returns available chat model ids. Throws LLMError on 401/403. */
  listModels(apiKey: string): Promise<string[]>;
  /** Returns the assistant text. With json: true the text must be a JSON object (caller parses). */
  complete(apiKey: string, model: string, opts: CompleteOptions): Promise<string>;
}

export class LLMError extends Error {
  constructor(
    message: string,
    public readonly provider: ProviderId,
    public readonly status?: number,
  ) {
    super(message);
    this.name = "LLMError";
  }
}

/** A provider bound to a user's decrypted key and chosen model. Server-only. */
export interface BoundLLM {
  provider: ProviderId;
  model: string;
  complete(opts: CompleteOptions): Promise<string>;
  /** complete() with json: true, then parse (tolerates ```json fences / leading prose). Retries once on parse failure. */
  completeJSON<T>(opts: Omit<CompleteOptions, "json">): Promise<T>;
}
