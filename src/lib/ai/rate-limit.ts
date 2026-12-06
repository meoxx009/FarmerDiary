import { NextResponse, type NextRequest } from "next/server";
import enDict from "@/i18n/en.json";
import { checkUserRateLimit, requireApiSession } from "@/lib/auth/api-guard";
import { createSupabaseAdminClient } from "@/lib/auth/supabase-admin";

export type AiUsageKind = "chat" | "disease" | "planner";

export const AI_DAILY_LIMITS: Readonly<Record<AiUsageKind, number>> = {
  chat: 30,
  disease: 5,
  planner: 10,
};

const DAY_WINDOW_MS = 24 * 60 * 60 * 1000;

export type AiGuardResult =
  | {
      ok: true;
      userKey: string;
      supabaseUserId?: string;
      backend: "supabase" | "memory_fallback";
    }
  | { ok: false; response: NextResponse };

function buildRateLimitResponse(retryAfterSec: number): NextResponse {
  return NextResponse.json(
    {
      ok: false,
      code: "RATE_LIMIT",
      error: "RATE_LIMIT",
      message: enDict.foundation.aiRateLimitMessage,
    },
    {
      status: 429,
      headers: { "Retry-After": String(retryAfterSec) },
    }
  );
}

/**
 * Enforces authenticated user session (no guests) and daily per-user AI limits:
 * chat 30/day, disease 5/day, planner 10/day via Supabase `ai_usage` table,
 * falling back cleanly to the in-memory limiter if the table is unavailable.
 */
export async function requireAiRouteAccess(
  request: NextRequest,
  kind: AiUsageKind
): Promise<AiGuardResult> {
  const limit = AI_DAILY_LIMITS[kind];
  const session = await requireApiSession(
    request,
    `ai_auth_${kind}`,
    Number.MAX_SAFE_INTEGER,
    DAY_WINDOW_MS
  );
  if (!session.ok) {
    return session;
  }

  // AI routes require a real signed-in session (guest users get 401 and see Sign in CTA)
  if (session.isGuest) {
    return {
      ok: false,
      response: NextResponse.json(
        { ok: false, error: "unauthorized" },
        { status: 401 }
      ),
    };
  }

  const admin = createSupabaseAdminClient();
  if (admin && session.supabaseUserId) {
    const sinceIso = new Date(Date.now() - DAY_WINDOW_MS).toISOString();
    try {
      const { count, error } = await admin
        .from("ai_usage")
        .select("id", { count: "exact", head: true })
        .eq("user_id", session.supabaseUserId)
        .eq("kind", kind)
        .gte("created_at", sinceIso);

      if (error || count === null) {
        console.warn(
          "[ai_usage] table unavailable, falling back to in-memory limiter:",
          error?.code ?? "missing_count"
        );
      } else {
        if ((count ?? 0) >= limit) {
          return { ok: false, response: buildRateLimitResponse(3600) };
        }
        return {
          ok: true,
          userKey: session.userKey,
          supabaseUserId: session.supabaseUserId,
          backend: "supabase",
        };
      }
    } catch {
      console.warn("[ai_usage] query failed, falling back to in-memory limiter");
    }
  }

  const mem = checkUserRateLimit(
    `ai_daily:${kind}:${session.userKey}`,
    limit,
    DAY_WINDOW_MS
  );
  if (!mem.allowed) {
    return { ok: false, response: buildRateLimitResponse(mem.retryAfterSec) };
  }

  return {
    ok: true,
    userKey: session.userKey,
    supabaseUserId: session.supabaseUserId,
    backend: "memory_fallback",
  };
}

/**
 * Inserts one row into `public.ai_usage` after a successful AI call.
 */
export async function recordAiUsageSuccess(params: {
  kind: AiUsageKind;
  supabaseUserId?: string;
}): Promise<void> {
  if (!params.supabaseUserId) return;
  const admin = createSupabaseAdminClient();
  if (!admin) return;
  try {
    const { error } = await admin.from("ai_usage").insert({
      user_id: params.supabaseUserId,
      kind: params.kind,
    });
    if (error) {
      console.warn(
        "[ai_usage] insert skipped, using in-memory fallback:",
        error.code ?? "insert_error"
      );
    }
  } catch {
    console.warn("[ai_usage] insert exception, ignoring non-fatal error");
  }
}

/**
 * Logs only route, status, and latencyMs (never prompts, images, answers, or keys).
 */
export function logAiRouteMetric(
  route: string,
  status: number,
  startedAtMs: number
): void {
  console.info(
    JSON.stringify({
      route,
      status,
      latencyMs: Math.max(0, Date.now() - startedAtMs),
    })
  );
}
