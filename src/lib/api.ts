import "server-only";
import { NextResponse } from "next/server";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import type { ApiErrorCode } from "./types";
import { createServiceClient, createSupabaseServerClient } from "./supabase/server";
import { LLMError } from "./llm/types";

export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code?: ApiErrorCode,
  ) {
    super(message);
  }
}

export interface AuthedContext {
  user: User;
  userId: string;
  /** service-role client — always filter by userId */
  db: SupabaseClient;
}

/** Resolve the signed-in user from the session cookie. Throws HttpError(401) if missing. */
export async function requireUser(): Promise<AuthedContext> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new HttpError(401, "Not signed in", "unauthorized");
  return { user, userId: user.id, db: createServiceClient() };
}

export function json<T>(data: T, status = 200) {
  return NextResponse.json(data, { status });
}

/** Wrap a route handler: converts thrown HttpError / LLMError / unknown errors into JSON ApiError responses. */
export function route<Args extends unknown[]>(handler: (...args: Args) => Promise<Response>) {
  return async (...args: Args): Promise<Response> => {
    try {
      return await handler(...args);
    } catch (err) {
      if (err instanceof HttpError) {
        return json({ error: err.message, code: err.code }, err.status);
      }
      if (err instanceof LLMError) {
        const status = err.status === 401 || err.status === 403 ? 400 : 502;
        return json({ error: `${err.provider}: ${err.message}`, code: "llm_error" }, status);
      }
      console.error("[api] unhandled", err instanceof Error ? err.message : err);
      return json({ error: "Internal error" }, 500);
    }
  };
}

export async function readJson<T>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new HttpError(400, "Invalid JSON body", "bad_request");
  }
}
