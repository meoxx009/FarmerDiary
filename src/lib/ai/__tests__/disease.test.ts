import { describe, expect, it } from "vitest";
import { analyzeCropLeaf } from "../disease-provider";
import {
  DiseaseDiagnosisSchema,
  DiseaseRequestSchema,
  sanitizeDiseaseResult,
} from "../disease-schema";

describe("ai/disease schema & provider", () => {
  it("validates strict DiseaseDiagnosisSchema with zod", () => {
    const valid = DiseaseDiagnosisSchema.safeParse({
      possibleCondition: "Possible Leaf Spot",
      possibleCause: "Fungal spores in damp foliage",
      whatToDo: ["Inspect lower leaves"],
      organicOptions: ["Neem oil guidance via KVK"],
      chemicalOptions: [
        "Copper protectant — follow the product label and confirm with KVK.",
      ],
      riskAndSafety: ["Wear gloves while handling"],
      confidence: "Medium",
      notes: "Sample test note",
    });
    expect(valid.success).toBe(true);

    const badConfidence = DiseaseDiagnosisSchema.safeParse({
      possibleCondition: "Test",
      possibleCause: "Test",
      whatToDo: ["a"],
      organicOptions: ["b"],
      chemicalOptions: ["c"],
      riskAndSafety: ["d"],
      confidence: "Certain",
      notes: "bad",
    });
    expect(badConfidence.success).toBe(false);
  });

  it("strips numeric pesticide doses and appends product label + KVK rule", () => {
    const sanitized = sanitizeDiseaseResult(
      {
        possibleCondition: "Rust",
        possibleCause: "Fungal",
        whatToDo: ["Spray 2 ml/l water if severe"],
        organicOptions: ["Neem"],
        chemicalOptions: ["Use Triazole 2.5 ml/l in morning"],
        riskAndSafety: ["Wear gloves"],
        confidence: "Medium",
        notes: "",
      },
      "en"
    );

    expect(sanitized.whatToDo[0]).not.toMatch(/2\s*ml/i);
    expect(sanitized.chemicalOptions[0]).not.toMatch(/2\.5\s*ml/i);
    expect(sanitized.chemicalOptions[0]).toContain(
      "follow the product label and confirm with KVK"
    );
  });

  it("rejects oversized or unsupported MIME requests with zod", () => {
    const badMime = DiseaseRequestSchema.safeParse({
      crop: "wheat",
      locale: "en",
      imageBase64: "AAAA".repeat(10),
      mimeType: "application/pdf",
      fileSizeBytes: 1024,
    });
    expect(badMime.success).toBe(false);

    const tooLarge = DiseaseRequestSchema.safeParse({
      crop: "wheat",
      locale: "en",
      imageBase64: "AAAA".repeat(10),
      mimeType: "image/jpeg",
      fileSizeBytes: 10 * 1024 * 1024,
    });
    expect(tooLarge.success).toBe(false);
  });

  it("returns demo-labelled result without API key and supports low-confidence path", async () => {
    const originalKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;

    try {
      const normal = await analyzeCropLeaf({
        crop: "wheat",
        locale: "en",
        imageBase64: "AAAA".repeat(20),
        mimeType: "image/jpeg",
        fileSizeBytes: 2048,
      });
      expect(normal.demo).toBe(true);
      expect(normal.result.confidence).toBe("Medium");
      expect(normal.result.chemicalOptions[0]).toContain("KVK");

      const low = await analyzeCropLeaf({
        crop: "wheat",
        locale: "en",
        imageBase64: "AAAA".repeat(20),
        mimeType: "image/jpeg",
        fileSizeBytes: 2048,
        demoScenario: "low_confidence",
      });
      expect(low.demo).toBe(true);
      expect(low.result.confidence).toBe("Low");
      expect(low.result.riskAndSafety.join(" ")).toContain(
        "Please consult your KVK / agriculture expert."
      );
    } finally {
      if (originalKey !== undefined) {
        process.env.GEMINI_API_KEY = originalKey;
      }
    }
  });
});
