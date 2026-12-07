import { route, requireUser, json } from "@/lib/api";
import { listAgents } from "@/lib/tutor/engine";
import type { AgentsResponse } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route(async () => {
  const { userId, db } = await requireUser();
  return json<AgentsResponse>({ agents: await listAgents(db, userId) });
});
