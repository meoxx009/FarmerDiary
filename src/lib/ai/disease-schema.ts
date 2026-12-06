import { z } from "zod";
import type { Locale } from "@/i18n/types";

export const DiseaseConfidenceSchema = z.enum(["High", "Medium", "Low"]);

export const DiseaseDiagnosisSchema = z.object({
  possibleCondition: z.string().min(1),
  possibleCause: z.string().min(1),
  whatToDo: z.array(z.string().min(1)).min(1),
  organicOptions: z.array(z.string().min(1)).min(1),
  chemicalOptions: z.array(z.string().min(1)).min(1),
  riskAndSafety: z.array(z.string().min(1)).min(1),
  confidence: DiseaseConfidenceSchema,
  notes: z.string(),
});

export type DiseaseDiagnosis = z.infer<typeof DiseaseDiagnosisSchema>;

export const ALLOWED_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // 4 MB payload limit

const BASE64_PATTERN = /^[A-Za-z0-9+/=\s]+$/;

export function estimateBase64Bytes(base64: string): number {
  const clean = base64.replace(/\s+/g, "");
  const padding = clean.endsWith("==") ? 2 : clean.endsWith("=") ? 1 : 0;
  return Math.max(0, Math.floor((clean.length * 3) / 4) - padding);
}

export const DiseaseRequestSchema = z
  .object({
    crop: z.string().min(1).max(64),
    locale: z.enum(["hi", "en"]).default("hi"),
    imageBase64: z.string().min(16),
    mimeType: z.enum(ALLOWED_IMAGE_MIME_TYPES),
    fileSizeBytes: z.number().int().positive().max(MAX_UPLOAD_BYTES),
    demoScenario: z.enum(["normal", "low_confidence"]).optional(),
  })
  .superRefine((val, ctx) => {
    const raw = val.imageBase64.replace(/^data:[^;]+;base64,/, "");
    if (!BASE64_PATTERN.test(raw)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["imageBase64"],
        message: "invalid_base64",
      });
      return;
    }
    const decodedBytes = estimateBase64Bytes(raw);
    if (decodedBytes <= 0 || decodedBytes > MAX_UPLOAD_BYTES) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["imageBase64"],
        message: "image_exceeds_4mb",
      });
    }
  });

export type DiseaseRequest = z.infer<typeof DiseaseRequestSchema>;

const DOSAGE_PATTERN =
  /\b\d+(?:\.\d+)?\s*(?:ml|l|ltr|litre|liters|g|gm|grams|kg|ppm|%)\s*(?:\/\s*(?:l|litre|acre|ha|hectare))?/gi;

const LABEL_KVK_SUFFIX_EN = "follow the product label and confirm with KVK";
const LABEL_KVK_SUFFIX_HI =
  "उत्पाद लेबल पढ़ें और केवीके (KVK) से पुष्टि करें";

/**
 * Strips any numeric pesticide dosages and enforces label + KVK confirmation
 * across chemical option strings returned by any model or demo fixture.
 */
export function sanitizeDiseaseResult(
  raw: DiseaseDiagnosis,
  locale: Locale
): DiseaseDiagnosis {
  const suffix = locale === "hi" ? LABEL_KVK_SUFFIX_HI : LABEL_KVK_SUFFIX_EN;

  const cleanChemicalOptions = raw.chemicalOptions.map((line) => {
    const withoutDose = line.replace(DOSAGE_PATTERN, "").replace(/\s{2,}/g, " ").trim();
    const hasLabelAndKvk =
      /product label/i.test(withoutDose) ||
      /लेबल/i.test(withoutDose);
    const hasKvk = /kvk/i.test(withoutDose) || /केवीके/i.test(withoutDose);

    if (hasLabelAndKvk && hasKvk) {
      return withoutDose;
    }
    const base = withoutDose.replace(/[।.]+$/, "");
    return `${base} — ${suffix}.`;
  });

  const stripDose = (line: string) =>
    line.replace(DOSAGE_PATTERN, "").replace(/\s{2,}/g, " ").trim();

  const cleanWhatToDo = raw.whatToDo.map(stripDose);
  const cleanOrganic = raw.organicOptions.map(stripDose);
  const cleanRisk = raw.riskAndSafety.map(stripDose);
  const cleanNotes = stripDose(raw.notes);

  if (raw.confidence === "Low") {
    const combined = `${cleanWhatToDo.join(" ")} ${cleanRisk.join(" ")} ${cleanNotes}`;
    const hasConsultKvk =
      (/consult|confirm|सलाह|पुष्टि/i.test(combined) &&
        /kvk|केवीके|कृषि/i.test(combined));
    if (!hasConsultKvk) {
      cleanRisk.push(
        locale === "hi"
          ? "कम स्पष्टता — कृपया नज़दीकी कृषि विज्ञान केंद्र (KVK) / कृषि विशेषज्ञ से सलाह लें।"
          : "Please consult your KVK / agriculture expert."
      );
    }
  }

  return {
    ...raw,
    whatToDo: cleanWhatToDo,
    organicOptions: cleanOrganic,
    chemicalOptions: cleanChemicalOptions,
    riskAndSafety: cleanRisk,
    notes: cleanNotes,
  };
}
