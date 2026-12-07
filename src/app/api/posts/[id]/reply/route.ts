import { z } from "zod";
import { route, requireUser, json, readJson, HttpError } from "@/lib/api";
import { replyToPost } from "@/lib/tutor/engine";
import type { ReplyResponse } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const Body = z.object({ content: z.string().trim().min(1).max(2000) });

export const POST = route(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { userId, db } = await requireUser();
  const { id } = await ctx.params;
  const parsed = Body.safeParse(await readJson(req));
  if (!parsed.success) throw new HttpError(400, "A resposta deve ter entre 1 e 2000 caracteres", "bad_request");
  return json<ReplyResponse>(await replyToPost(db, userId, id, parsed.data.content));
});
