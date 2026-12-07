import type { ProviderId } from "../types";
import { LLMError, type BoundLLM, type ChatMessage, type CompleteOptions, type LLMProvider } from "./types";
import { openai } from "./openai";
import { anthropic } from "./anthropic";
import { gemini } from "./gemini";

export const PROVIDERS: Record<ProviderId, LLMProvider> = {
  openai,
  anthropic,
  google: gemini,
};

export function getProvider(id: ProviderId): LLMProvider {
  const p = PROVIDERS[id];
  if (!p) throw new Error(`Unknown provider: ${id}`);
  return p;
}

export function pickDefaultModel(provider: LLMProvider, models: string[]): string {
  for (const hint of provider.preferredModels) {
    const found = models.find((m) => m.includes(hint));
    if (found) return found;
  }
  if (models.length === 0 || models.includes(provider.defaultModel)) return provider.defaultModel;
  return models[0];
}

export function parseJSONLoose<T>(text: string): T {
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidates: string[] = [];
  if (fence) candidates.push(fence[1].trim());
  candidates.push(text.trim());
  const first = text.indexOf("{");
  const last = text.lastIndexOf("}");
  if (first !== -1 && last > first) candidates.push(text.slice(first, last + 1));
  for (const c of candidates) {
    try {
      return JSON.parse(c) as T;
    } catch {
      /* try next */
    }
  }
  throw new Error("Could not parse JSON from model output");
}

/**
 * Make a conversation valid for every provider: Anthropic and Gemini require strictly alternating
 * turns that start (and end) with the user. Threads start with the agent's post, so we prepend a
 * user turn, merge consecutive same-role turns and make sure the last turn is the user's.
 */
export function normalizeMessages(messages: ChatMessage[]): ChatMessage[] {
  const out: ChatMessage[] = [];
  for (const m of messages) {
    if (!m.content.trim()) continue;
    const prev = out[out.length - 1];
    if (prev && prev.role === m.role) prev.content += "\n\n" + m.content;
    else out.push({ role: m.role, content: m.content });
  }
  if (out.length === 0 || out[0].role !== "user") {
    out.unshift({ role: "user", content: "(Início da conversa. Siga as instruções do sistema.)" });
  }
  if (out[out.length - 1].role !== "user") {
    out.push({ role: "user", content: "(Continue seguindo as instruções do sistema.)" });
  }
  return out;
}

export function bindLLM(providerId: ProviderId, apiKey: string, model: string): BoundLLM {
  const provider = getProvider(providerId);
  const complete = (opts: CompleteOptions) =>
    provider.complete(apiKey, model, { ...opts, messages: normalizeMessages(opts.messages) });
  return {
    provider: providerId,
    model,
    complete,
    async completeJSON<T>(opts: Omit<CompleteOptions, "json">): Promise<T> {
      const out = await complete({ ...opts, json: true });
      try {
        return parseJSONLoose<T>(out);
      } catch {
        const retryMessages: ChatMessage[] = [
          ...opts.messages,
          { role: "assistant", content: out },
          { role: "user", content: "Your previous output was not valid JSON. Reply with only the JSON object." },
        ];
        const out2 = await complete({ ...opts, messages: retryMessages, json: true });
        try {
          return parseJSONLoose<T>(out2);
        } catch {
          throw new LLMError("Model did not return valid JSON", providerId);
        }
      }
    },
  };
}
