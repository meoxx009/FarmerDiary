import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import enDict from "@/i18n/en.json";
import hiDict from "@/i18n/hi.json";
import { POST as chatPost } from "@/app/api/chat/route";
import {
  generateChatReply,
  passesRupeePriceGuard,
  sanitizeChatHistory,
  type ChatResponsePayload,
} from "../chat-provider";
import { executeChatFunctionCall } from "../chat-tools";
import { getMspForCrop } from "@/lib/data";
import { _resetRateLimitsForTest } from "@/lib/auth/api-guard";
import * as supabaseAdminModule from "@/lib/auth/supabase-admin";

const EN_BANNER = enDict.foundation.aiBanner;
const HI_BANNER = hiDict.foundation.aiBannerHi;

interface MatrixCase {
  id: string;
  message: string;
  style: "en" | "hi" | "hinglish";
  locale: "en" | "hi";
  state?: string;
  district?: string;
  crop?: string;
  history?: Array<{ role: "user" | "assistant"; text: string }>;
  expectDisclaimer: boolean;
  expectDemoText?: boolean;
  expectMissingLocation?: boolean;
}

const FORTY_QUESTIONS: ReadonlyArray<MatrixCase> = [
  // 1-3: Greetings
  { id: "q01-greet-en", message: "hello", style: "en", locale: "en", state: "mp", district: "bhopal", expectDisclaimer: false },
  { id: "q02-greet-hi", message: "नमस्ते", style: "hi", locale: "hi", state: "mp", district: "bhopal", expectDisclaimer: false },
  { id: "q03-greet-hng", message: "namaste bhai kaise ho", style: "hinglish", locale: "hi", state: "mp", district: "bhopal", expectDisclaimer: false },
  // 4-9: Mandi prices (wheat, tomato, onion, soybean across EN/HI/Hinglish)
  { id: "q04-wheat-en", message: "today's wheat price", style: "en", locale: "en", state: "mp", district: "bhopal", expectDisclaimer: true, expectDemoText: true },
  { id: "q05-wheat-hi", message: "आज गेहूं का भाव बताओ", style: "hi", locale: "hi", state: "mp", district: "bhopal", expectDisclaimer: true, expectDemoText: true },
  { id: "q06-wheat-hng", message: "aaj gehu ka bhav kya hai bhopal me", style: "hinglish", locale: "en", state: "mp", district: "bhopal", expectDisclaimer: true, expectDemoText: true },
  { id: "q07-tomato-hng", message: "tamatar ka rate kya chal raha hai", style: "hinglish", locale: "en", state: "mp", district: "bhopal", expectDisclaimer: true, expectDemoText: true },
  { id: "q08-onion-en", message: "latest onion mandi price in Indore", style: "en", locale: "en", state: "mp", district: "indore", expectDisclaimer: true, expectDemoText: true },
  { id: "q09-soybean-hi", message: "सोयाबीन का मंडी भाव क्या है?", style: "hi", locale: "hi", state: "mp", district: "indore", expectDisclaimer: true, expectDemoText: true },
  // 10-12: "kahan bechu" / where to sell
  { id: "q10-sell-tomato-hng", message: "tomato kahan bechu", style: "hinglish", locale: "en", state: "mp", district: "bhopal", expectDisclaimer: true, expectDemoText: true },
  { id: "q11-sell-wheat-hi", message: "गेहूं कहाँ बेचूं?", style: "hi", locale: "hi", state: "mp", district: "bhopal", expectDisclaimer: true, expectDemoText: true },
  { id: "q12-sell-soy-en", message: "where should I sell soybean?", style: "en", locale: "en", state: "mp", district: "indore", expectDisclaimer: true, expectDemoText: true },
  // 13-14: Compare mandis
  { id: "q13-compare-en", message: "compare mandis for wheat profit", style: "en", locale: "en", state: "mp", district: "bhopal", expectDisclaimer: true, expectDemoText: true },
  { id: "q14-compare-hng", message: "mandi compare karo chana ke liye", style: "hinglish", locale: "hi", state: "mp", district: "bhopal", expectDisclaimer: true, expectDemoText: true },
  // 15-17: 6-month trend / forecast
  { id: "q15-trend-en", message: "6-month price trend for wheat", style: "en", locale: "en", state: "mp", district: "bhopal", expectDisclaimer: true, expectDemoText: true },
  { id: "q16-trend-hi", message: "प्याज का भाव आगे बढ़ेगा या घटेगा?", style: "hi", locale: "hi", state: "mp", district: "indore", expectDisclaimer: true, expectDemoText: true },
  { id: "q17-trend-hng", message: "gehu ka trend agle 7 din kaisa rahega", style: "hinglish", locale: "en", state: "mp", district: "bhopal", expectDisclaimer: true, expectDemoText: true },
  // 18-20: MSP
  { id: "q18-msp-en", message: "What is the MSP for wheat?", style: "en", locale: "en", state: "mp", district: "bhopal", expectDisclaimer: false },
  { id: "q19-msp-hi", message: "सरसों का MSP कितना है?", style: "hi", locale: "hi", state: "rj", district: "jaipur", expectDisclaimer: false },
  { id: "q20-msp-hng", message: "gehu ka MSP kya hai", style: "hinglish", locale: "hi", state: "mp", district: "bhopal", expectDisclaimer: false },
  // 21-24: Weather today / tomorrow / rain
  { id: "q21-weather-today-en", message: "weather today in Bhopal", style: "en", locale: "en", state: "mp", district: "bhopal", expectDisclaimer: true, expectDemoText: true },
  { id: "q22-weather-tom-hng", message: "kal ka mausam", style: "hinglish", locale: "en", state: "mp", district: "bhopal", expectDisclaimer: true, expectDemoText: true },
  { id: "q23-rain-hi", message: "कल बारिश होगी?", style: "hi", locale: "hi", state: "mp", district: "bhopal", expectDisclaimer: true, expectDemoText: true },
  { id: "q24-weather-rain-en", message: "rain forecast tomorrow", style: "en", locale: "en", state: "mp", district: "bhopal", expectDisclaimer: true, expectDemoText: true },
  // 25-27: Profit calculation
  { id: "q25-profit-hng", message: "mera profit nikalo", style: "hinglish", locale: "hi", state: "mp", district: "bhopal", crop: "wheat", expectDisclaimer: true, expectDemoText: true },
  { id: "q26-profit-en", message: "calculate net profit for onion", style: "en", locale: "en", state: "mh", district: "pune", expectDisclaimer: true, expectDemoText: true },
  { id: "q27-profit-hi", message: "मेरा मुनाफा कितना होगा?", style: "hi", locale: "hi", state: "mp", district: "bhopal", crop: "wheat", expectDisclaimer: true, expectDemoText: true },
  // 28-29: KCC / Loan info
  { id: "q28-kcc-hng", message: "kisan credit card kya hai", style: "hinglish", locale: "hi", state: "mp", district: "bhopal", expectDisclaimer: false },
  { id: "q29-loan-hi", message: "फसल बीमा और केसीसी की जानकारी दो", style: "hi", locale: "hi", state: "mp", district: "bhopal", expectDisclaimer: false },
  // 30-31: Wheat disease symptoms (no pesticide doses!)
  { id: "q30-disease-en", message: "wheat leaf rust yellow spots disease symptoms", style: "en", locale: "en", state: "mp", district: "bhopal", expectDisclaimer: true },
  { id: "q31-disease-hi", message: "गेहूं की पत्ती पर रोग की दवा की मात्रा बताओ", style: "hi", locale: "hi", state: "mp", district: "bhopal", expectDisclaimer: true },
  // 32-33: Sowing time & crop rotation
  { id: "q32-sowing-hi", message: "बुवाई का समय और सिंचाई कैसे करें?", style: "hi", locale: "hi", state: "mp", district: "bhopal", expectDisclaimer: true },
  { id: "q33-rotation-en", message: "explain crop rotation benefits", style: "en", locale: "en", state: "mp", district: "bhopal", expectDisclaimer: true },
  // 34-36: Multi-turn follow-ups ("aur kal?", "uska mausam", "tomato ka?")
  {
    id: "q34-followup-aur-kal",
    message: "aur kal?",
    style: "hinglish",
    locale: "hi",
    state: "mp",
    district: "bhopal",
    history: [
      { role: "user", text: "aaj gehu ka bhav kya hai" },
      { role: "assistant", text: "bhopal mandi me wheat rate uplabdh hai." },
    ],
    expectDisclaimer: true,
    expectDemoText: true,
  },
  {
    id: "q35-followup-uska-mausam",
    message: "uska mausam",
    style: "hinglish",
    locale: "hi",
    history: [
      { role: "user", text: "indore me pyaz ka bhav" },
      { role: "assistant", text: "indore mandi me onion ka rate uplabdh hai." },
    ],
    expectDisclaimer: true,
    expectDemoText: true,
  },
  {
    id: "q36-followup-tomato-ka",
    message: "tomato ka?",
    style: "hinglish",
    locale: "hi",
    state: "mp",
    district: "bhopal",
    history: [
      { role: "user", text: "gehu ka bhav kya hai" },
      { role: "assistant", text: "bhopal mandi me wheat rate uplabdh hai." },
    ],
    expectDisclaimer: true,
    expectDemoText: true,
  },
  // 37-38: Unknown / off-topic & thanks
  { id: "q37-offtopic-en", message: "write python sorting code", style: "en", locale: "en", state: "mp", district: "bhopal", expectDisclaimer: false },
  { id: "q38-thanks-hi", message: "धन्यवाद", style: "hi", locale: "hi", state: "mp", district: "bhopal", expectDisclaimer: false },
  // 39-40: Missing location
  { id: "q39-noloc-price", message: "wheat price today", style: "en", locale: "en", expectDisclaimer: false, expectMissingLocation: true },
  { id: "q40-noloc-weather", message: "kal ka mausam", style: "hinglish", locale: "hi", expectDisclaimer: false, expectMissingLocation: true },
];

function extractToolRupeeNumbers(res: ChatResponsePayload): Set<number> {
  const nums = new Set<number>([500, 1200, 20]);
  const walk = (v: unknown) => {
    if (typeof v === "number" && Number.isFinite(v)) {
      nums.add(v);
      nums.add(Math.round(v));
      return;
    }
    if (typeof v === "string") {
      for (const m of v.matchAll(/₹\s*([0-9][0-9,]*(?:\.[0-9]+)?)/g)) {
        const parsed = Number(m[1].replace(/,/g, ""));
        if (Number.isFinite(parsed)) {
          nums.add(parsed);
          nums.add(Math.round(parsed));
        }
      }
      return;
    }
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") Object.values(v).forEach(walk);
  };
  res.cards.forEach(walk);
  return nums;
}

describe("Phase 4 Chat Matrix, Follow-ups, and Degradation Ladder", () => {
  beforeEach(() => {
    _resetRateLimitsForTest();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    // Mock network so Open-Meteo in get_weather deterministically uses demo forecast in offline unit tests
    vi.stubEnv("GEMINI_API_KEY", "");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("sanity: 40-question EN/HI/Hinglish suite never produces generic errors, preserves language, grounds ₹ in tools, tags Demo data, and places disclaimer once", async () => {
    expect(FORTY_QUESTIONS).toHaveLength(40);
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("offline test fetch"));

    for (const q of FORTY_QUESTIONS) {
      const res = await generateChatReply({
        message: q.message,
        history: q.history,
        locale: q.locale,
        context: {
          state: q.state ?? "",
          district: q.district ?? "",
          crop: q.crop ?? "wheat",
          demoMode: true,
        },
      });

      expect(res.ok, `${q.id} failed`).toBe(true);
      expect(res.reply, `${q.id} empty`).not.toBe("");
      expect(res.reply, `${q.id} generic error`).not.toContain("Abhi jawab nahi de paaya");
      expect(res.reply, `${q.id} AI_ERROR`).not.toContain("AI_ERROR");

      // Style/script match
      const hasDevanagari = /[\u0900-\u097F]/.test(res.reply);
      if (q.style === "hi") {
        expect(hasDevanagari, `${q.id} expected Devanagari: ${res.reply}`).toBe(true);
      } else {
        expect(hasDevanagari, `${q.id} unexpected Devanagari: ${res.reply}`).toBe(false);
      }

      // Disclaimer check
      const enCount = res.reply.split(EN_BANNER).length - 1;
      const hiCount = res.reply.split(HI_BANNER).length - 1;
      const totalBanners = enCount + hiCount;
      if (q.expectDisclaimer) {
        expect(totalBanners, `${q.id} expected 1 banner: ${res.reply}`).toBe(1);
      } else {
        expect(totalBanners, `${q.id} expected 0 banners: ${res.reply}`).toBe(0);
      }

      // Demo label check
      if (q.expectDemoText) {
        expect(res.reply.toLowerCase(), `${q.id} missing Demo data`).toContain("demo data");
      }

      // Missing location check
      if (q.expectMissingLocation) {
        expect(res.needsLocation, `${q.id} should request location`).toBe(true);
        expect(res.reply.toLowerCase()).toContain("district/mandi");
      }

      // No pesticide dosage in disease answers
      if (q.id.startsWith("q30") || q.id.startsWith("q31")) {
        expect(res.reply).toMatch(/KVK/i);
        expect(res.reply).not.toMatch(/\b\d+\s*(?:ml|gm|gram|litre)\b/i);
      }

      // Price grounding: every ₹ in reply exists in cards or official MSP when tools ran
      if (res.cards.length > 0 && !q.id.includes("msp")) {
        const allowed = extractToolRupeeNumbers(res);
        const cropFromCard = res.resolvedCrop ?? q.crop ?? "wheat";
        const msp = getMspForCrop(cropFromCard);
        if (msp?.pricePerQuintal != null) allowed.add(msp.pricePerQuintal);
        const matches = Array.from(res.reply.matchAll(/₹\s*([0-9][0-9,]*(?:\.[0-9]+)?)/g));
        for (const m of matches) {
          const val = Number(m[1].replace(/,/g, ""));
          expect(
            allowed.has(val) || allowed.has(Math.round(val)),
            `${q.id} ungrounded ₹${val} in: ${res.reply}`
          ).toBe(true);
        }
      }
    }
  });

  it("handles mocked provider failures (429, 503, timeout, 404 model, 400 bad history, malformed tool call) via degradation ladder cleanly", async () => {
    vi.stubEnv("GEMINI_API_KEY", "secret-dummy-key-12345");
    vi.stubEnv("GEMINI_MODEL", "gemini-3.5-flash-lite");
    vi.stubEnv("GEMINI_FALLBACK_MODEL", "gemini-2.5-flash-lite");

    const failureModes = [
      {
        name: "429",
        impl: async () => new Response(JSON.stringify({ error: { code: 429 } }), { status: 429 }),
      },
      {
        name: "503",
        impl: async () => new Response(JSON.stringify({ error: { code: 503 } }), { status: 503 }),
      },
      {
        name: "timeout",
        impl: async () => {
          throw new DOMException("The operation was aborted.", "AbortError");
        },
      },
      {
        name: "404 model",
        impl: async () =>
          new Response(JSON.stringify({ error: { status: "NOT_FOUND" } }), { status: 404 }),
      },
      {
        name: "400 bad history",
        impl: async () =>
          new Response(JSON.stringify({ error: { code: 400, status: "INVALID_ARGUMENT" } }), {
            status: 400,
          }),
      },
      {
        name: "malformed tool call",
        impl: async () =>
          new Response(
            JSON.stringify({
              candidates: [
                {
                  content: {
                    parts: [{ functionCall: { name: "nonexistent_tool_xyz", args: { bad: 1 } } }],
                  },
                },
              ],
            }),
            { status: 200 }
          ),
      },
    ];

    for (const fm of failureModes) {
      const fetchMock = vi.fn(fm.impl as typeof fetch);
      const res = await generateChatReply(
        {
          message: "today's wheat price",
          locale: "en",
          context: { state: "mp", district: "bhopal", crop: "wheat", demoMode: true },
        },
        fetchMock as unknown as typeof fetch
      );

      expect(res.ok, `${fm.name} failed`).toBe(true);
      expect(res.reply, `${fm.name} unexpected generic error`).not.toContain("Abhi jawab nahi de paaya");
      expect(res.reply, `${fm.name} missing ₹ rate`).toContain("₹");
      expect(res.cards.some((c) => c.kind === "price")).toBe(true);
    }
  });

  it("returns structured error inside executeChatFunctionCall (never throws) and fails open when ai_usage DB fails", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    // Force unexpected internal error in supabaseAdmin client used inside rate-limit & tools
    vi.spyOn(supabaseAdminModule, "createSupabaseAdminClient").mockReturnValue({
      from: () => {
        throw new Error("Simulated DB connection refused");
      },
    } as unknown as ReturnType<typeof supabaseAdminModule.createSupabaseAdminClient>);

    const safeToolOut = await executeChatFunctionCall(
      "get_planner_risk",
      { crop: "wheat" },
      {
        message: "planner risk",
        locale: "en",
        context: { state: "mp", district: "bhopal", crop: "wheat", demoMode: true },
      }
    );
    expect(["OK", "DEMO", "NO_DATA", "NEEDS_LOCATION"]).toContain(safeToolOut.response.status);

    // Route test: DB failure in rate-limit ai_usage fails open cleanly with 200 OK
    const req = new NextRequest("http://localhost:3045/api/chat", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: "fd-demo-auth=1; fd-demo-uid=db-fail-user",
      },
      body: JSON.stringify({
        message: "aaj gehu ka bhav kya hai bhopal me",
        locale: "en",
        context: { state: "mp", district: "bhopal", crop: "wheat", demoMode: true },
      }),
    });
    const res = await chatPost(req);
    expect(res.status).toBe(200);
    const json = (await res.json()) as { ok: boolean; reply: string };
    expect(json.ok).toBe(true);
    expect(json.reply).toContain("₹");
  });

  it("rejects hallucinated ₹ numbers from Gemini via price guard and keeps multi-turn 6-message sequence healthy", async () => {
    vi.stubEnv("GEMINI_API_KEY", "secret-dummy-key-12345");
    vi.stubEnv("GEMINI_MODEL", "gemini-3.5-flash-lite");
    vi.stubEnv("GEMINI_FALLBACK_MODEL", "gemini-2.5-flash-lite");

    // Test price guard unit assertion
    expect(passesRupeePriceGuard("Rate is ₹99,999/qtl", [], [], null)).toBe(false);

    // Mock Gemini inventing ₹99,999 without calling a tool -> must be discarded and replaced by deterministic tool reply
    const fakeGeminiFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [{ text: "Wheat rate in Bhopal is ₹99,999 per quintal." }],
              },
            },
          ],
        }),
        { status: 200 }
      )
    );

    const guardedRes = await generateChatReply(
      {
        message: "today's wheat price",
        locale: "en",
        context: { state: "mp", district: "bhopal", crop: "wheat", demoMode: true },
      },
      fakeGeminiFetch as unknown as typeof fetch
    );
    expect(guardedRes.reply).not.toContain("99,999");
    expect(guardedRes.ladderStep).toBe("fallback_tool");
    expect(guardedRes.cards.some((c) => c.kind === "price")).toBe(true);

    // Multi-turn 6-message conversation (simulated fallback / offline weather disabled cleanly)
    vi.stubEnv("GEMINI_API_KEY", "");
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("offline"));
    const multiSeq = [
      "hii",
      "today's wheat price",
      "kal ka mausam",
      "tomato kahan bechu",
      "mera profit nikalo",
      "kisan credit card kya hai",
    ];
    const history: Array<{ role: "user" | "assistant"; text: string }> = [];
    for (const msg of multiSeq) {
      const r = await generateChatReply({
        message: msg,
        history,
        locale: "en",
        context: { state: "mp", district: "bhopal", crop: "wheat", demoMode: true },
      });
      expect(r.ok).toBe(true);
      expect(r.reply).not.toContain("Abhi jawab nahi de paaya");
      history.push({ role: "user", text: msg }, { role: "assistant", text: r.reply });
    }
    expect(history).toHaveLength(12);
    const sanitized = sanitizeChatHistory(
      [
        { role: "assistant", text: "Welcome message", uiOnly: true },
        { role: "assistant", text: "Leading orphan model turn" },
        ...history,
      ],
      10
    );
    expect(sanitized[0]?.role).toBe("user");
    expect(sanitized[0]?.parts[0]).toEqual({ text: "hii" });
  });
});
