import { route, requireUser, json } from "@/lib/api";
import { getAgentDetail } from "@/lib/tutor/engine";
import type { AgentDetailResponse } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route(async (_req: Request, ctx: { params: Promise<{ handle: string }> }) => {
  const { userId, db } = await requireUser();
  const { handle } = await ctx.params;
  return json<AgentDetailResponse>(await getAgentDetail(db, userId, handle));
});
