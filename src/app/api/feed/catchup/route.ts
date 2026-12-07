import { route, requireUser, json } from "@/lib/api";
import { catchUp } from "@/lib/tutor/engine";
import type { CatchupResponse } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export const POST = route(async () => {
  const { userId, db } = await requireUser();
  return json<CatchupResponse>({ posts: await catchUp(db, userId) });
});
