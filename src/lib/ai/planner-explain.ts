import { z } from "zod";
import type { Locale } from "@/i18n/types";
import {
  appendStandardDisclaimerOnce,
  buildGroundedSystemInstruction,
  callGeminiGenerateContent,
  isGeminiConfigured,
} from "./gemini";

export const PlannerExplainRiskCategorySchema = z.object({
  id: z.string().min(1),
  score: z.number().nullable(),
  band: z.enum(["Low", "Medium", "High"]).nullable(),
  basis: z.string(),
  reason: z.string().optional(),
});

export const PlannerExplainCropSchema = z.object({
  cropId: z.string().min(1),
  cropName: z.string().min(1),
  rank: z.number().int().min(1),
  potentialIndex: z.number(),
  overallRisk: z.number().nullable(),
  riskBand: z.enum(["Low", "Medium", "High"]).nullable(),
  riskCategories: z.array(PlannerExplainRiskCategorySchema).max(5).optional(),
  coveragePct: z.number(),
  confidence: z.enum(["High", "Medium", "Low"]),
  method: z.string(),
  marketRange: z
    .object({
      low: z.number(),
      high: z.number(),
    })
    .nullable(),
  profitPerAcreRange: z
    .object({
      low: z.number(),
      high: z.number(),
    })
    .nullable(),
  mspLabel: z.string(),
});

export const PlannerExplainRequestSchema = z.object({
  locale: z.enum(["hi", "en"]),
  planningSeasonLabel: z.string().min(1),
  areaAcres: z.number().positive(),
  water: z.enum(["irrigated", "rainfed", "mixed"]),
  riskPreference: z.enum(["low", "balanced", "high"]),
  rankingFormula: z.string().min(1),
  demo: z.boolean(),
  crops: z.array(PlannerExplainCropSchema).min(1).max(6),
});

export type PlannerExplainRequest = z.infer<typeof PlannerExplainRequestSchema>;

export interface PlannerExplainResponse {
  mode: "basic" | "live";
  summary: string;
}

const FORBIDDEN_PHRASE_PATTERNS: ReadonlyArray<{
  pattern: RegExp;
  replacement: string;
}> = [
  { pattern: /\bguaranteed\b/gi, replacement: "historical" },
  { pattern: /\bwill\s+earn\b/gi, replacement: "shows an estimated range of" },
  { pattern: /\bsure\s+profit\b/gi, replacement: "estimated range" },
];

export function sanitizePlannerExplanation(raw: string): string {
  let clean = raw.trim();
  for (const rule of FORBIDDEN_PHRASE_PATTERNS) {
    clean = clean.replace(rule.pattern, rule.replacement);
  }
  return clean;
}

function fmtInr(num: number): string {
  const r = Math.round(num);
  return `${r < 0 ? "-" : ""}₹${Math.abs(r).toLocaleString("en-IN")}`;
}

export function buildBasicPlannerExplanation(
  input: PlannerExplainRequest
): string {
  const top = [...input.crops].sort((a, b) => a.rank - b.rank)[0];
  if (!top) return "";

  const isHi: boolean = (input.locale as Locale) === "hi";
  const priceText = top.marketRange
    ? `${fmtInr(top.marketRange.low)}–${fmtInr(top.marketRange.high)}/qtl`
    : isHi
      ? "पर्याप्त मंडी भाव डेटा उपलब्ध नहीं"
      : "insufficient market price history";

  const profitText = top.profitPerAcreRange
    ? `${fmtInr(top.profitPerAcreRange.low)}–${fmtInr(top.profitPerAcreRange.high)}/acre`
    : null;

  const riskText =
    top.overallRisk !== null && top.riskBand
      ? `${top.overallRisk}/100 (${top.riskBand})`
      : isHi
        ? "पर्याप्त डेटा नहीं"
        : "Not enough data";

  if (isHi) {
    const parts = [
      `${input.planningSeasonLabel} के लिए पिछले भावों के आधार पर ${top.cropName} तुलनात्मक रूप से मजबूत दिखती है (रैंक #${top.rank}, सापेक्ष सूचकांक ${top.potentialIndex.toFixed(0)}/100)।`,
      `अनुमानित मंडी भाव दायरा: ${priceText} (${top.confidence} विश्वास, विधि: ${top.method})।`,
      `सांकेतिक जोखिम स्कोर: ${riskText}, डेटा कवरेज ${top.coveragePct.toFixed(0)}%।`,
    ];
    if (profitText) {
      parts.push(`आपके दर्ज उपज और खर्च पर प्रति एकड़ अनुमानित दायरा: ${profitText}।`);
    } else {
      parts.push(`उपज व लागत दर्ज न होने से मुनाफा दायरा नहीं जोड़ा गया है।`);
    }
    return sanitizePlannerExplanation(parts.join(" "));
  }

  const parts = [
    `For ${input.planningSeasonLabel}, ${top.cropName} looks relatively stronger based on past prices (Rank #${top.rank}, relative index ${top.potentialIndex.toFixed(0)}/100).`,
    `Expected harvest price estimated range: ${priceText} (${top.confidence} confidence, method: ${top.method}).`,
    `Indicative risk score: ${riskText} with ${top.coveragePct.toFixed(0)}% data coverage.`,
  ];
  if (profitText) {
    parts.push(`Estimated profit range from your inputs: ${profitText}.`);
  } else {
    parts.push(`Yield and cost inputs were not entered, so no profit estimate was invented.`);
  }
  return sanitizePlannerExplanation(parts.join(" "));
}

const PLANNER_ROLE_INSTRUCTION = `You explain an ALREADY-COMPUTED FarmerDiary season planner risk score and its 5 category scores in plain farmer-friendly language.
STRICT PLANNER RULES:
1. Explain ONLY the already-computed overallRisk, 5 riskCategories scores, marketRange, profitPerAcreRange, confidence, and data basis tags present in the JSON payload.
2. NEVER recompute, alter, or adjust any score, weight, or ranking number.
3. NEVER invent prices, yields, costs, crop names, or percentages.
4. Keep the response to 3-4 concise sentences.`;

export async function explainPlannerResult(
  input: PlannerExplainRequest,
  fetchImpl?: typeof fetch
): Promise<PlannerExplainResponse> {
  if (!isGeminiConfigured()) {
    return {
      mode: "basic",
      summary: appendStandardDisclaimerOnce(
        buildBasicPlannerExplanation(input),
        input.locale
      ),
    };
  }

  const text = await callGeminiGenerateContent({
    systemInstruction: buildGroundedSystemInstruction({
      locale: input.locale,
      roleInstruction: PLANNER_ROLE_INSTRUCTION,
    }),
    contents: [
      {
        role: "user",
        parts: [{ text: JSON.stringify(input) }],
      },
    ],
    temperature: 0.1,
    maxOutputTokens: 320,
    fetchImpl,
  });

  return {
    mode: "live",
    summary: appendStandardDisclaimerOnce(
      sanitizePlannerExplanation(text),
      input.locale
    ),
  };
}
