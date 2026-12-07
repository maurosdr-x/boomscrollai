import type { LLMProvider } from "./types";
import { LLMError } from "./types";
import { fetchJson } from "./http";

// Operator-level override for OpenAI-compatible gateways (Azure/OpenRouter/local proxy). Not user-controlled.
const BASE = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
const DROP = /embedding|tts|whisper|dall-e|image|audio|realtime|transcribe|search|moderation|instruct/;

export const openai: LLMProvider = {
  id: "openai",
  label: "ChatGPT (OpenAI)",
  defaultModel: "gpt-5.6-sol",
  preferredModels: ["gpt-6.2", "gpt-6", "gpt-5.6", "gpt-5", "gpt-4.1", "gpt-4o"],

  async listModels(apiKey) {
    const data = (await fetchJson("openai", `${BASE}/models`, {
      headers: { Authorization: `Bearer ${apiKey}` },
    })) as { data?: { id: string }[] };
    return (data.data ?? [])
      .map((m) => m.id)
      .filter((id) => (id.startsWith("gpt-") || /^o\d/.test(id)) && !DROP.test(id))
      .sort()
      .reverse();
  },

  async complete(apiKey, model, opts) {
    const body: Record<string, unknown> = {
      model,
      messages: [{ role: "system", content: opts.system }, ...opts.messages],
      max_completion_tokens: opts.maxTokens ?? 2000,
    };
    if (opts.json) body.response_format = { type: "json_object" };
    const data = (await fetchJson("openai", `${BASE}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body,
    })) as { choices?: { message?: { content?: string | null } }[] };
    const text = data.choices?.[0]?.message?.content;
    if (!text) throw new LLMError("Empty response from model", "openai");
    return text;
  },
};
