import type { LLMProvider } from "./types";
import { LLMError } from "./types";
import { fetchJson } from "./http";

const BASE = "https://api.anthropic.com/v1";

function headers(apiKey: string): Record<string, string> {
  return { "x-api-key": apiKey, "anthropic-version": "2023-06-01", "content-type": "application/json" };
}

export const anthropic: LLMProvider = {
  id: "anthropic",
  label: "Claude (Anthropic)",
  defaultModel: "claude-sonnet-5-5",
  preferredModels: ["claude-sonnet-5-5", "claude-opus-5-5", "claude-haiku-5-5", "claude-sonnet", "claude-opus"],

  async listModels(apiKey) {
    const data = (await fetchJson("anthropic", `${BASE}/models?limit=100`, {
      headers: headers(apiKey),
    })) as { data?: { id: string }[] };
    return (data.data ?? []).map((m) => m.id);
  },

  async complete(apiKey, model, opts) {
    const data = (await fetchJson("anthropic", `${BASE}/messages`, {
      method: "POST",
      headers: headers(apiKey),
      body: { model, system: opts.system, messages: opts.messages, max_tokens: opts.maxTokens ?? 2000 },
    })) as { content?: { type: string; text?: string }[] };
    const text = (data.content ?? [])
      .filter((b) => b.type === "text" && typeof b.text === "string")
      .map((b) => b.text)
      .join("");
    if (!text) throw new LLMError("Empty response from model", "anthropic");
    return text;
  },
};
