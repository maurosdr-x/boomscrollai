import { route, requireUser, json } from "@/lib/api";
import { toggleLike } from "@/lib/tutor/engine";
import type { LikeResponse } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export const POST = route(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { userId, db } = await requireUser();
  const { id } = await ctx.params;
  return json<LikeResponse>(await toggleLike(db, userId, id));
});
