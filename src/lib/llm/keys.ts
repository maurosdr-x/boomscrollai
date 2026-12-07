import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ApiKeyInfo, ProviderId, SaveKeyRequest, SaveKeyResponse } from "../types";
import { decryptSecret, encryptSecret, type EncryptedSecret } from "../crypto/pq";
import { bindLLM, getProvider, pickDefaultModel } from "./index";
import type { BoundLLM } from "./types";

const INFO_COLS = "provider, key_hint, model, alg, created_at";

export function keyHint(apiKey: string): string {
  if (apiKey.length < 10) return "…" + apiKey.slice(-2);
  return apiKey.slice(0, 3) + "…" + apiKey.slice(-4);
}

const aadFor = (userId: string, provider: ProviderId) => `${userId}:${provider}`;

function fail(error: { message: string } | null, what: string): void {
  if (error) throw new Error(`${what}: ${error.message}`);
}

export async function saveUserKey(db: SupabaseClient, userId: string, req: SaveKeyRequest): Promise<SaveKeyResponse> {
  const apiKey = req.api_key.trim();
  const provider = getProvider(req.provider);
  const models = await provider.listModels(apiKey); // throws LLMError on invalid key
  const model = req.model && models.includes(req.model) ? req.model : pickDefaultModel(provider, models);
  const enc = encryptSecret(apiKey, aadFor(userId, req.provider));

  const { data, error } = await db
    .from("user_api_keys")
    .upsert(
      {
        user_id: userId,
        provider: req.provider,
        alg: enc.alg,
        key_id: enc.key_id,
        kem_ct: enc.kem_ct,
        nonce: enc.nonce,
        ciphertext: enc.ciphertext,
        key_hint: keyHint(apiKey),
        model,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,provider" },
    )
    .select(INFO_COLS)
    .single();
  fail(error, "save key");

  const { data: profile, error: pErr } = await db
    .from("profiles")
    .select("preferred_provider")
    .eq("id", userId)
    .maybeSingle();
  fail(pErr, "load profile");
  if (req.make_default || !profile?.preferred_provider) {
    const { error: uErr } = await db
      .from("profiles")
      .update({ preferred_provider: req.provider, preferred_model: model })
      .eq("id", userId);
    fail(uErr, "update profile");
  }
  return { key: data as ApiKeyInfo, models };
}

export async function listUserKeys(db: SupabaseClient, userId: string): Promise<ApiKeyInfo[]> {
  const { data, error } = await db
    .from("user_api_keys")
    .select(INFO_COLS)
    .eq("user_id", userId)
    .order("created_at", { ascending: true });
  fail(error, "list keys");
  return (data ?? []) as ApiKeyInfo[];
}

export async function deleteUserKey(db: SupabaseClient, userId: string, provider: ProviderId): Promise<void> {
  const { error } = await db.from("user_api_keys").delete().eq("user_id", userId).eq("provider", provider);
  fail(error, "delete key");
  const { data: profile } = await db.from("profiles").select("preferred_provider").eq("id", userId).maybeSingle();
  if (profile?.preferred_provider !== provider) return;
  const remaining = await listUserKeys(db, userId);
  const next = remaining[0];
  const { error: uErr } = await db
    .from("profiles")
    .update({ preferred_provider: next?.provider ?? null, preferred_model: next?.model ?? null })
    .eq("id", userId);
  fail(uErr, "update profile");
}

async function loadKeyRow(db: SupabaseClient, userId: string, provider: ProviderId) {
  const { data, error } = await db
    .from("user_api_keys")
    .select("provider, alg, key_id, kem_ct, nonce, ciphertext, model")
    .eq("user_id", userId)
    .eq("provider", provider)
    .maybeSingle();
  fail(error, "load key");
  return data as (EncryptedSecret & { provider: ProviderId; model: string | null }) | null;
}

export async function getUserLLM(db: SupabaseClient, userId: string, prefer?: ProviderId): Promise<BoundLLM | null> {
  const { data: profile } = await db
    .from("profiles")
    .select("preferred_provider, preferred_model")
    .eq("id", userId)
    .maybeSingle();
  const order: ProviderId[] = [];
  if (prefer) order.push(prefer);
  if (profile?.preferred_provider) order.push(profile.preferred_provider as ProviderId);
  let row = null;
  for (const p of order) {
    row = await loadKeyRow(db, userId, p);
    if (row) break;
  }
  if (!row) {
    const { data, error } = await db
      .from("user_api_keys")
      .select("provider, alg, key_id, kem_ct, nonce, ciphertext, model")
      .eq("user_id", userId)
      .order("created_at", { ascending: true })
      .limit(1);
    fail(error, "load key");
    row = (data?.[0] ?? null) as typeof row;
  }
  if (!row) return null;
  const apiKey = decryptSecret(row, aadFor(userId, row.provider));
  const provider = getProvider(row.provider);
  const model =
    row.model ??
    (profile?.preferred_provider === row.provider ? profile.preferred_model : null) ??
    provider.defaultModel;
  return bindLLM(row.provider, apiKey, model);
}

export async function listModelsForUser(db: SupabaseClient, userId: string, provider: ProviderId): Promise<string[]> {
  const row = await loadKeyRow(db, userId, provider);
  if (!row) return [];
  return getProvider(provider).listModels(decryptSecret(row, aadFor(userId, provider)));
}
