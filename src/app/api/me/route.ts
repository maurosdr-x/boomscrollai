import { route, requireUser, json, HttpError } from "@/lib/api";
import { listUserKeys } from "@/lib/llm/keys";
import type { AreaSlug, MeResponse, Profile } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route(async () => {
  const { userId, db } = await requireUser();
  const [{ data: profile, error }, { data: areas, error: aErr }, keys] = await Promise.all([
    db.from("profiles").select("*").eq("id", userId).maybeSingle(),
    db.from("user_areas").select("area").eq("user_id", userId).order("created_at", { ascending: true }),
    listUserKeys(db, userId),
  ]);
  if (error || aErr) throw new Error(`me: ${(error ?? aErr)?.message}`);
  if (!profile) throw new HttpError(404, "Profile not found", "not_found");
  return json<MeResponse>({
    profile: profile as Profile,
    areas: (areas ?? []).map((a) => a.area as AreaSlug),
    keys,
  });
});
