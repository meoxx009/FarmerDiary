import { afterEach, describe, expect, it, vi } from "vitest";
import {
  PlannerExplainRequestSchema,
  buildBasicPlannerExplanation,
  explainPlannerResult,
  sanitizePlannerExplanation,
} from "../planner-explain";

describe("/api/planner/explain helper", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  const samplePayload = {
    locale: "en" as const,
    planningSeasonLabel: "Zaid 2027",
    areaAcres: 4,
    water: "mixed" as const,
    riskPreference: "balanced" as const,
    rankingFormula: "rankScore = potentialIndex * (1 - 0.5 * (overallRisk / 100))",
    demo: true,
    crops: [
      {
        cropId: "moong",
        cropName: "Moong",
        rank: 1,
        potentialIndex: 72,
        overallRisk: 38,
        riskBand: "Medium" as const,
        coveragePct: 70,
        confidence: "Medium" as const,
        method: "seasonal history",
        marketRange: { low: 7200, high: 8100 },
        profitPerAcreRange: null,
        mspLabel: "MSP not loaded",
      },
    ],
  };

  it("validates request payload via Zod and rejects missing crops", () => {
    expect(PlannerExplainRequestSchema.safeParse(samplePayload).success).toBe(true);
    expect(
      PlannerExplainRequestSchema.safeParse({ ...samplePayload, crops: [] })
        .success
    ).toBe(false);
  });

  it("falls back to basic mode without GEMINI_API_KEY in both en and hi with no forbidden phrases", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    const enOut = await explainPlannerResult(samplePayload);
    expect(enOut.mode).toBe("basic");
    expect(enOut.summary).toContain("Moong");
    expect(enOut.summary).toContain("7,200");
    expect(enOut.summary).toContain("is not guaranteed");
    expect(
      enOut.summary.replace(/not guaranteed/gi, "")
    ).not.toMatch(/guaranteed|will earn|sure profit/i);

    const hiText = buildBasicPlannerExplanation({
      ...samplePayload,
      locale: "hi",
    });
    expect(hiText).toContain("Moong");
    expect(hiText.replace(/not guaranteed/gi, "")).not.toMatch(
      /guaranteed|will earn|sure profit/i
    );
  });

  it("strips forbidden promises via sanitizePlannerExplanation", () => {
    const cleaned = sanitizePlannerExplanation(
      "This gives guaranteed returns and you will earn ₹50,000 sure profit."
    );
    expect(cleaned.toLowerCase()).not.toContain("guaranteed");
    expect(cleaned.toLowerCase()).not.toContain("will earn");
    expect(cleaned.toLowerCase()).not.toContain("sure profit");
  });
});
