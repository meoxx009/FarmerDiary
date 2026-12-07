import { NextRequest, NextResponse } from "next/server";
import { generateChatReply } from "@/lib/ai/chat-provider";
import { ChatRequestSchema } from "@/lib/ai/chat-tools";
import { GeminiClientError } from "@/lib/ai/gemini";
import {
  logAiRouteMetric,
  recordAiUsageSuccess,
  requireAiRouteAccess,
} from "@/lib/ai/rate-limit";

export const maxDuration = 30;

export async function POST(request: NextRequest) {
  const startedAt = Date.now();
  let status = 200;

  try {
    const guard = await requireAiRouteAccess(request, "chat");
    if (!guard.ok) {
      status = guard.response.status;
      return guard.response;
    }

    const body: unknown = await request.json().catch(() => null);
    const parsed = ChatRequestSchema.safeParse(body);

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

    const chatInput = {
      ...parsed.data,
      history: (parsed.data.history ?? []).slice(-20),
    };

    const wantsStream =
      Boolean(parsed.data.stream) ||
      (request.headers.get("accept") ?? "").includes("text/event-stream");

    if (!wantsStream) {
      const result = await generateChatReply(chatInput);
      await recordAiUsageSuccess({
        kind: "chat",
        supabaseUserId: guard.supabaseUserId,
      });
      return NextResponse.json(result, {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      });
    }

    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        const sendEvent = (event: string, data: unknown) => {
          controller.enqueue(
            encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
          );
        };

        try {
          const result = await generateChatReply(chatInput, undefined, {
            onToken: (delta) => {
              sendEvent("token", { text: delta });
            },
          });

          await recordAiUsageSuccess({
            kind: "chat",
            supabaseUserId: guard.supabaseUserId,
          });

          sendEvent("done", {
            ...result,
            latencyMs: Date.now() - startedAt,
          });
        } catch (err) {
          if (err instanceof GeminiClientError) {
            status = err.httpStatus;
            sendEvent("error", {
              ok: false,
              code: err.detailCode ?? err.code,
            });
          } else {
            status = 500;
            sendEvent("error", { ok: false, code: "E_PROVIDER" });
          }
        } finally {
          logAiRouteMetric("/api/chat", status, startedAt);
          controller.close();
        }
      },
    });

    return new Response(stream, {
      status: 200,
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    });
  } catch (err) {
    if (err instanceof GeminiClientError) {
      status = err.httpStatus;
      return NextResponse.json(
        { ok: false, code: err.code, error: err.code },
        { status }
      );
    }
    status = 500;
    return NextResponse.json(
      { ok: false, code: "AI_ERROR", error: "AI_ERROR" },
      { status }
    );
  } finally {
    logAiRouteMetric("/api/chat", status, startedAt);
  }
}
