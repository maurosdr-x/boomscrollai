import { z } from "zod";
import { route, requireUser, json, readJson, HttpError } from "@/lib/api";
import { deleteUserKey, listUserKeys, saveUserKey } from "@/lib/llm/keys";
import type { ApiKeyInfo, SaveKeyResponse } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const provider = z.enum(["openai", "anthropic", "google"]);
const SaveSchema = z.object({
  provider,
  api_key: z.string().trim().min(8).max(500),
  model: z.string().min(1).max(200).optional(),
  make_default: z.boolean().optional(),
});

export const GET = route(async () => {
  const { userId, db } = await requireUser();
  return json<{ keys: ApiKeyInfo[] }>({ keys: await listUserKeys(db, userId) });
});

export const POST = route(async (req: Request) => {
  const { userId, db } = await requireUser();
  const parsed = SaveSchema.safeParse(await readJson(req));
  if (!parsed.success) throw new HttpError(400, "Invalid request body", "bad_request");
  return json<SaveKeyResponse>(await saveUserKey(db, userId, parsed.data));
});

export const DELETE = route(async (req: Request) => {
  const { userId, db } = await requireUser();
  const p = provider.safeParse(new URL(req.url).searchParams.get("provider"));
  if (!p.success) throw new HttpError(400, "Invalid provider", "bad_request");
  await deleteUserKey(db, userId, p.data);
  return json({ ok: true as const });
});
