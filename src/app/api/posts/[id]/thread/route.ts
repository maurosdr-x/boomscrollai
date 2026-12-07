import { route, requireUser, json } from "@/lib/api";
import { getThread } from "@/lib/tutor/engine";
import type { ThreadResponse } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { userId, db } = await requireUser();
  const { id } = await ctx.params;
  return json<ThreadResponse>(await getThread(db, userId, id));
});
