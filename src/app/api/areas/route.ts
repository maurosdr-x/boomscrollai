import { z } from "zod";
import { route, requireUser, json, readJson, HttpError } from "@/lib/api";
import { addAreas } from "@/lib/tutor/engine";
import type { AreaSlug, OnboardingResponse } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({ areas: z.array(z.string()).min(1).max(20) });

export const POST = route(async (req: Request) => {
  const { userId, db } = await requireUser();
  const parsed = Body.safeParse(await readJson(req));
  if (!parsed.success) throw new HttpError(400, "Invalid request body", "bad_request");
  return json<OnboardingResponse>(await addAreas(db, userId, parsed.data.areas as AreaSlug[]));
});
