import { afterEach, describe, expect, it, vi } from "vitest";
import { generateChatReply } from "../chat-provider";
import { executeChatFunctionCall } from "../chat-tools";
import { _resetRateLimitsForTest } from "@/lib/auth/api-guard";

describe("Phase 4 & 5: 12 farm weather advice chat queries (EN/HI/Hinglish + follow-ups + guards)", () => {
  const baseContext = {
    state: "mp",
    district: "bhopal",
    crop: "wheat",
    demoMode: true,
    today: "2026-12-08",
    season: "rabi" as const,
  };

  afterEach(() => {
    _resetRateLimitsForTest();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("getFarmAdvice returns {status, cards, updatedAt, source} and never throws even on fetch failure", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("network down"));
    const res = await executeChatFunctionCall(
      "getFarmAdvice",
      { topic: "spray", crop: "wheat", location: "bhopal" },
      {
        message: "spray kab karu",
        locale: "en",
        context: baseContext,
      }
    );
    expect(["OK", "DEMO"]).toContain(res.response.status);
    expect(res.response.source).toBe("Open-Meteo");
    expect(typeof res.response.updatedAt).toBe("string");
    expect(Array.isArray(res.response.cards)).toBe(true);
    expect((res.response.cards as unknown[]).length).toBeGreaterThan(0);

    const missingLoc = await executeChatFunctionCall(
      "getFarmAdvice",
      { topic: "irrigation" },
      {
        message: "aaj sinchai karu?",
        locale: "en",
        context: { state: "", district: "", crop: "", demoMode: true },
      }
    );
    expect(missingLoc.response.status).toBe("NEEDS_LOCATION");
  });

  const TWELVE_QUESTIONS: ReadonlyArray<{
    id: string;
    message: string;
    locale: "en" | "hi";
    history?: Array<{ role: "user" | "assistant"; text: string }>;
    expectRegex: RegExp;
  }> = [
    {
      id: "01-hinglish-spray",
      message: "spray kab karu",
      locale: "en",
      expectRegex: /(spray|window|wind|rain|kvk)/i,
    },
    {
      id: "02-hinglish-khad",
      message: "aaj khad dalu kya",
      locale: "en",
      expectRegex: /(fertilizer|top-dressing|soil test|kvk|rain)/i,
    },
    {
      id: "03-hinglish-sinchai",
      message: "aaj sinchai karu?",
      locale: "en",
      expectRegex: /(irrigation|soil|rain|frost|kvk)/i,
    },
    {
      id: "04-hinglish-paala",
      message: "paala padega?",
      locale: "en",
      expectRegex: /(frost|cold|temp|°c|kvk)/i,
    },
    {
      id: "05-hi-spray",
      message: "गेहूँ में छिड़काव कब करें?",
      locale: "hi",
      expectRegex: /(छिड़काव|हवा|बारिश|KVK)/i,
    },
    {
      id: "06-hi-khad",
      message: "आज खाद डालूं क्या?",
      locale: "hi",
      expectRegex: /(खाद|मिट्टी|KVK)/i,
    },
    {
      id: "07-hi-sinchai",
      message: "सिंचाई अभी करूं या रुकूं?",
      locale: "hi",
      expectRegex: /(सिंचाई|नमी|बारिश|KVK)/i,
    },
    {
      id: "08-en-harvest",
      message: "Is this a good window to harvest and dry mustard?",
      locale: "en",
      expectRegex: /(harvest|dry|drying|rain|kvk)/i,
    },
    {
      id: "09-en-heat-wind",
      message: "Any heat stress or strong storm warning for cotton?",
      locale: "en",
      expectRegex: /(heat|wind|gust|storm|°c|kvk)/i,
    },
    {
      id: "10-en-disease-pressure",
      message: "Is fungal disease pressure high for tomato right now?",
      locale: "en",
      expectRegex: /(disease|fungal|humidity|scout|kvk)/i,
    },
    {
      id: "11-followup-crop-switch",
      message: "What about potato?",
      locale: "en",
      history: [
        { role: "user", text: "spray kab karu" },
        { role: "assistant", text: "Bhopal spray window looks calm." },
      ],
      expectRegex: /(spray|window|wind|rain|kvk)/i,
    },
    {
      id: "12-en-sowing",
      message: "Can I do sowing and weeding in field work today?",
      locale: "en",
      expectRegex: /(sowing|rabi|kharif|zaid|rain|wind|kvk)/i,
    },
  ];

  it("answers all 12 English/Hindi/Hinglish farm advice questions with grounded metrics and zero error bubbles", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("offline"));

    for (const q of TWELVE_QUESTIONS) {
      const res = await generateChatReply({
        message: q.message,
        locale: q.locale,
        history: q.history,
        context: baseContext,
      });

      expect(res.ok, `${q.id} failed ok`).toBe(true);
      expect(res.reply, `${q.id} showed generic fallback`).not.toContain(
        "Abhi jawab nahi de paaya"
      );
      expect(res.reply, `${q.id} contained 'live'`).not.toMatch(/\blive\b/i);
      expect(res.reply, `${q.id} matched chemical dose`).not.toMatch(
        /\b\d+\s*(ml\/l|gram|ppm|kg\/acre)\b/i
      );
      expect(res.reply, `${q.id} missed expected content`).toMatch(q.expectRegex);
      expect(res.toolsCalled, `${q.id} did not call getFarmAdvice`).toContain(
        "getFarmAdvice"
      );
    }
  });

  it("rejects fabricated Gemini metric (e.g. 99°C) via number guard and falls back to exact tool card output", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    vi.stubEnv("GEMINI_MODEL", "gemini-test");
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("open-meteo offline"));

    let geminiTurn = 0;
    const mockFetch = vi.fn(async () => {
      geminiTurn += 1;
      if (geminiTurn === 1) {
        return new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  role: "model",
                  parts: [
                    {
                      functionCall: {
                        name: "getFarmAdvice",
                        args: { topic: "spray", crop: "wheat", location: "bhopal" },
                      },
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                role: "model",
                parts: [
                  {
                    text: "Bhopal me 99°C garmi aur 88 km/h hawa hai, spray 5 ml/l karein.",
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as unknown as typeof fetch;

    const reply = await generateChatReply(
      {
        message: "spray kab karu?",
        locale: "en",
        context: baseContext,
      },
      mockFetch
    );

    expect(reply.ok).toBe(true);
    expect(reply.ladderStep).toBe("fallback_tool");
    expect(reply.reply).not.toContain("99°C");
    expect(reply.reply).not.toContain("88 km/h");
    expect(reply.reply).not.toContain("5 ml/l");
    expect(reply.reply.toLowerCase()).toContain("kvk");
  });
});
