import { timingSafeEqual } from "node:crypto";
import { route, json, HttpError } from "@/lib/api";
import { createServiceClient } from "@/lib/supabase/server";
import { runCatchupForIdleUsers } from "@/lib/tutor/engine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60; // fits Vercel Hobby; the engine stops starting users after ~45s

function authorize(req: Request): void {
  const secret = process.env.CRON_SECRET;
  if (!secret) throw new HttpError(401, "Unauthorized", "unauthorized");
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  if (got.length !== want.length || !timingSafeEqual(got, want)) {
    throw new HttpError(401, "Unauthorized", "unauthorized");
  }
}

const handler = route(async (req: Request) => {
  authorize(req);
  return json(await runCatchupForIdleUsers(createServiceClient()));
});

export const GET = handler;
export const POST = handler;
