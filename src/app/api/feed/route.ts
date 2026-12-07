import { route, requireUser, json, HttpError } from "@/lib/api";
import { getFeed } from "@/lib/tutor/engine";
import type { FeedResponse } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route(async (req: Request) => {
  const { userId, db } = await requireUser();
  const { data: profile, error } = await db.from("profiles").select("onboarded").eq("id", userId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!profile?.onboarded) throw new HttpError(409, "Onboarding not completed", "not_onboarded");
  const url = new URL(req.url);
  const cursor = url.searchParams.get("cursor") || undefined;
  if (cursor && Number.isNaN(Date.parse(cursor))) throw new HttpError(400, "Invalid cursor", "bad_request");
  const agentHandle = url.searchParams.get("agent") || undefined;
  return json<FeedResponse>(await getFeed(db, userId, { cursor, agentHandle }));
});
