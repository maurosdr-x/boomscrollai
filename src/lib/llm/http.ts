import { LLMError } from "./types";
import type { ProviderId } from "../types";

/** fetch JSON with timeout; throws LLMError with the provider's message on non-2xx. Never includes keys. */
export async function fetchJson(
  provider: ProviderId,
  url: string,
  init: { method?: string; headers: Record<string, string>; body?: unknown },
): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: init.method ?? "GET",
      headers: init.headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: AbortSignal.timeout(90_000),
    });
  } catch (e) {
    const name = e instanceof Error ? e.name : "";
    throw new LLMError(name === "TimeoutError" ? "Request timed out" : "Network error contacting provider", provider);
  }
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    /* non-JSON body */
  }
  if (!res.ok) {
    const d = data as { error?: { message?: string } | string; message?: string } | null;
    const msg =
      (typeof d?.error === "object" ? d.error?.message : typeof d?.error === "string" ? d.error : undefined) ??
      d?.message ??
      `HTTP ${res.status}`;
    throw new LLMError(msg, provider, res.status);
  }
  return data;
}
