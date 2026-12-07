import { z } from "zod";
import { route, requireUser, json, readJson, HttpError } from "@/lib/api";
import { onboardUser } from "@/lib/tutor/engine";
import type { OnboardingResponse } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  areas: z.array(z.string()).min(1).max(20),
  display_name: z.string().max(100).optional(),
  handle: z.string().max(40).optional(),
});

export const POST = route(async (req: Request) => {
  const { userId, db } = await requireUser();
  const parsed = Body.safeParse(await readJson(req));
  if (!parsed.success) throw new HttpError(400, "Invalid request body", "bad_request");
  const body = parsed.data;
  return json<OnboardingResponse>(await onboardUser(db, userId, body as Parameters<typeof onboardUser>[2]));
});
