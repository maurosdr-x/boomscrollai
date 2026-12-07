import { z } from "zod";
import { route, requireUser, json, readJson, HttpError } from "@/lib/api";
import type { Profile } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PatchSchema = z
  .object({
    display_name: z.string().trim().min(1).max(50),
    preferred_provider: z.enum(["openai", "anthropic", "google"]),
    preferred_model: z.string().min(1).max(200),
  })
  .partial()
  .strict();

export const PATCH = route(async (req: Request) => {
  const { userId, db } = await requireUser();
  const parsed = PatchSchema.safeParse(await readJson(req));
  if (!parsed.success) throw new HttpError(400, "Invalid request body", "bad_request");
  const body = parsed.data;
  const update: Record<string, unknown> = {};
  if (body.display_name !== undefined) update.display_name = body.display_name;

  if (body.preferred_provider !== undefined) {
    const { data: key, error } = await db
      .from("user_api_keys")
      .select("provider")
      .eq("user_id", userId)
      .eq("provider", body.preferred_provider)
      .maybeSingle();
    if (error) throw new Error(`profile: ${error.message}`);
    if (!key) throw new HttpError(400, "Save an API key for this provider first", "no_api_key");
    update.preferred_provider = body.preferred_provider;
    update.preferred_model = body.preferred_model ?? null;
    if (body.preferred_model !== undefined) {
      const { error: kErr } = await db
        .from("user_api_keys")
        .update({ model: body.preferred_model, updated_at: new Date().toISOString() })
        .eq("user_id", userId)
        .eq("provider", body.preferred_provider);
      if (kErr) throw new Error(`profile: ${kErr.message}`);
    }
  } else if (body.preferred_model !== undefined) {
    update.preferred_model = body.preferred_model;
    const { data: cur } = await db.from("profiles").select("preferred_provider").eq("id", userId).maybeSingle();
    if (cur?.preferred_provider) {
      await db
        .from("user_api_keys")
        .update({ model: body.preferred_model, updated_at: new Date().toISOString() })
        .eq("user_id", userId)
        .eq("provider", cur.preferred_provider);
    }
  }

  if (Object.keys(update).length === 0) throw new HttpError(400, "Nothing to update", "bad_request");
  const { data, error } = await db.from("profiles").update(update).eq("id", userId).select("*").single();
  if (error) throw new Error(`profile: ${error.message}`);
  return json<{ profile: Profile }>({ profile: data as Profile });
});
