import { NextRequest, NextResponse } from "next/server";
import { analyzeCropLeaf } from "@/lib/ai/disease-provider";
import { DiseaseRequestSchema } from "@/lib/ai/disease-schema";
import { GeminiClientError } from "@/lib/ai/gemini";
import {
  logAiRouteMetric,
  recordAiUsageSuccess,
  requireAiRouteAccess,
} from "@/lib/ai/rate-limit";

export async function POST(request: NextRequest) {
  const startedAt = Date.now();
  let status = 200;

  try {
    const guard = await requireAiRouteAccess(request, "disease");
    if (!guard.ok) {
      status = guard.response.status;
      return guard.response;
    }

    const body: unknown = await request.json().catch(() => null);
    const parsed = DiseaseRequestSchema.safeParse(body);

    if (!parsed.success) {
      status = 400;
      return NextResponse.json(
        {
          ok: false,
          error: "invalid_request",
          issues: parsed.error.issues.map((i) => i.message),
        },
        { status }
      );
    }

    const analysis = await analyzeCropLeaf(parsed.data);

    await recordAiUsageSuccess({
      kind: "disease",
      supabaseUserId: guard.supabaseUserId,
    });

    return NextResponse.json({
      ok: true,
      demo: analysis.demo,
      provider: analysis.provider,
      result: analysis.result,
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
    logAiRouteMetric("/api/disease", status, startedAt);
  }
}
