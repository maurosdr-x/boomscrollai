import { z } from "zod";
import { route, requireUser, json, readJson, HttpError } from "@/lib/api";
import { requestTopic } from "@/lib/tutor/engine";
import type { TopicResponse } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const Body = z.object({ content: z.string().trim().min(3).max(500) });

export const POST = route(async (req: Request) => {
  const { userId, db } = await requireUser();
  const parsed = Body.safeParse(await readJson(req));
  if (!parsed.success) throw new HttpError(400, "O pedido deve ter entre 3 e 500 caracteres", "bad_request");
  return json<TopicResponse>(await requestTopic(db, userId, parsed.data.content));
});
