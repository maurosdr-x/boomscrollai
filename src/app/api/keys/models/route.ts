import { z } from "zod";
import { route, requireUser, json, HttpError } from "@/lib/api";
import { listModelsForUser, listUserKeys } from "@/lib/llm/keys";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route(async (req: Request) => {
  const { userId, db } = await requireUser();
  const p = z.enum(["openai", "anthropic", "google"]).safeParse(new URL(req.url).searchParams.get("provider"));
  if (!p.success) throw new HttpError(400, "Invalid provider", "bad_request");
  const keys = await listUserKeys(db, userId);
  if (!keys.some((k) => k.provider === p.data)) throw new HttpError(404, "No key stored for this provider", "not_found");
  return json({ models: await listModelsForUser(db, userId, p.data) });
});
