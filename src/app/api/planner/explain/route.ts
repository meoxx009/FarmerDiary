import { NextRequest, NextResponse } from "next/server";
import { GeminiClientError } from "@/lib/ai/gemini";
import {
  explainPlannerResult,
  PlannerExplainRequestSchema,
} from "@/lib/ai/planner-explain";
import {
  logAiRouteMetric,
  recordAiUsageSuccess,
  requireAiRouteAccess,
} from "@/lib/ai/rate-limit";

export async function POST(request: NextRequest) {
  const startedAt = Date.now();
  let status = 200;

  try {
    const guard = await requireAiRouteAccess(request, "planner");
    if (!guard.ok) {
      status = guard.response.status;
      return guard.response;
    }

    const body: unknown = await request.json().catch(() => null);
    const parsed = PlannerExplainRequestSchema.safeParse(body);

    if (!parsed.success) {
      status = 400;
      return NextResponse.json(
        {
          ok: false,
          error: "invalid_planner_payload",
          issues: parsed.error.issues.map((i) => i.message),
        },
        { status }
      );
    }

    const out = await explainPlannerResult(parsed.data);

    await recordAiUsageSuccess({
      kind: "planner",
      supabaseUserId: guard.supabaseUserId,
    });

    return NextResponse.json({
      ok: true,
      mode: out.mode,
      summary: out.summary,
    });
  } catch (err) {
    if (err instanceof GeminiClientError) {
      status = err.httpStatus;
      return NextResponse.json(
        { ok: false, code: err.code, error: err.code },
        { status }
      );
    }
    status = 502;
    return NextResponse.json(
      { ok: false, code: "AI_ERROR", error: "AI_ERROR" },
      { status }
    );
  } finally {
    logAiRouteMetric("/api/planner/explain", status, startedAt);
  }
}
