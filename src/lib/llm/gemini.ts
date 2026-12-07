import type { LLMProvider } from "./types";
import { LLMError } from "./types";
import { fetchJson } from "./http";

const BASE = "https://generativelanguage.googleapis.com/v1beta";
const DROP = /embedding|tts|image|aqa/;

export const gemini: LLMProvider = {
  id: "google",
  label: "Gemini (Google)",
  defaultModel: "gemini-3.8-flash",
  preferredModels: ["gemini-4", "gemini-3.8-flash", "gemini-3", "gemini-2.5-pro", "gemini-2.5-flash"],

  async listModels(apiKey) {
    const data = (await fetchJson("google", `${BASE}/models?pageSize=200`, {
      headers: { "x-goog-api-key": apiKey },
    })) as { models?: { name: string; supportedGenerationMethods?: string[] }[] };
    return (data.models ?? [])
      .filter((m) => m.supportedGenerationMethods?.includes("generateContent") && m.name.includes("gemini"))
      .map((m) => m.name.replace(/^models\//, ""))
      .filter((id) => !DROP.test(id))
      .sort()
      .reverse();
  },

  async complete(apiKey, model, opts) {
    const generationConfig: Record<string, unknown> = { maxOutputTokens: opts.maxTokens ?? 2000 };
    if (opts.json) generationConfig.responseMimeType = "application/json";
    const data = (await fetchJson("google", `${BASE}/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "x-goog-api-key": apiKey, "Content-Type": "application/json" },
      body: {
        systemInstruction: { parts: [{ text: opts.system }] },
        contents: opts.messages.map((m) => ({
          role: m.role === "assistant" ? "model" : "user",
          parts: [{ text: m.content }],
        })),
        generationConfig,
      },
    })) as {
      candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
      promptFeedback?: { blockReason?: string };
    };
    if (data.promptFeedback?.blockReason) {
      throw new LLMError(`Prompt blocked: ${data.promptFeedback.blockReason}`, "google");
    }
    const cand = data.candidates?.[0];
    const text = (cand?.content?.parts ?? []).map((p) => p.text ?? "").join("");
    if (!text) throw new LLMError(`Empty response${cand?.finishReason ? ` (${cand.finishReason})` : ""}`, "google");
    return text;
  },
};
