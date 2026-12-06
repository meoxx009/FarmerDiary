import type { Locale } from "@/i18n/types";
import {
  buildGroundedSystemInstruction,
  callGeminiGenerateContent,
  GeminiClientError,
  isGeminiConfigured,
} from "./gemini";
import {
  DiseaseDiagnosisSchema,
  sanitizeDiseaseResult,
  type DiseaseDiagnosis,
  type DiseaseRequest,
} from "./disease-schema";

export interface DiseaseAnalysisResponse {
  demo: boolean;
  provider: "demo" | "gemini";
  result: DiseaseDiagnosis;
}

const DISEASE_ROLE_INSTRUCTION = `You are an agricultural crop-leaf inspection helper for Indian farmers.
Respond ONLY with strict JSON matching:
{
  "possibleCondition": string,
  "possibleCause": string,
  "whatToDo": string[],
  "organicOptions": string[],
  "chemicalOptions": string[],
  "riskAndSafety": string[],
  "confidence": "High" | "Medium" | "Low",
  "notes": string
}
MANDATORY DISEASE RULES:
1. Must identify a tentative possibleCause (likely cause), confidence ("High" | "Medium" | "Low"), and clear general care steps in whatToDo.
2. NEVER give pesticide, fungicide, or fertiliser doses, measurements, dilution ratios, or spray volumes.
3. In chemicalOptions, ONLY name active-ingredient categories and always say "follow the product label and confirm with your local KVK".
4. NEVER claim certainty (use tentative wording like "possible", "may indicate").
5. If the image does not clearly show a plant leaf, is blurry, too dark, or unclear, return confidence: "Low" and explicitly say "consult KVK / agriculture expert".`;

function buildDemoDiagnosis(
  crop: string,
  locale: Locale,
  lowConfidence: boolean
): DiseaseDiagnosis {
  if (lowConfidence) {
    if (locale === "hi") {
      return {
        possibleCondition: "स्पष्ट पत्ती या रोग लक्षण नहीं दिखा (अस्पष्ट छवि)",
        possibleCause:
          "फोटो में पत्ती बहुत दूर, धुंधली, कम रोशनी में है या पौधे का स्पष्ट हिस्सा दिखाई नहीं दे रहा।",
        whatToDo: [
          "दिन की साफ रोशनी में एक ही पत्ती का पास से स्पष्ट फोटो लें।",
          "यदि फसल में धब्बे बढ़ रहे हैं, तो तुरंत नज़दीकी कृषि विज्ञान केंद्र (KVK) से संपर्क करें।",
        ],
        organicOptions: [
          "कृषि विशेषज्ञ से पुष्टि होने तक केवल प्रभावित सूखी पत्तियों को हाथ से अलग करें।",
        ],
        chemicalOptions: [
          "बिना पक्की पहचान के किसी रसायन का छिड़काव न करें — उत्पाद लेबल पढ़ें और केवीके (KVK) से पुष्टि करें।",
        ],
        riskAndSafety: [
          "अस्पष्ट पहचान पर दवा छिड़कने से फसल और खर्च दोनों का नुकसान हो सकता है।",
          "Please consult your KVK / agriculture expert.",
        ],
        confidence: "Low",
        notes:
          "नमूना परिणाम (Demo): फोटो स्पष्ट न होने पर सिस्टम कम विश्वास (Low) दिखाता है।",
      };
    }

    return {
      possibleCondition: "Leaf symptoms unclear or non-plant image",
      possibleCause:
        "The uploaded photo appears blurry, shadowed, too far away, or does not clearly isolate a crop leaf.",
      whatToDo: [
        "Retake a close-up photo of one affected leaf in bright, even daylight without shadows.",
        "Please consult your KVK / agriculture expert before taking treatment action.",
      ],
      organicOptions: [
        "Avoid unverified sprays; inspect underside of leaves for insects or mildew first.",
      ],
      chemicalOptions: [
        "Do not apply chemicals on an unclear image — follow the product label and confirm with KVK.",
      ],
      riskAndSafety: [
        "Spraying without verified field diagnosis risks crop burn and wasted cost.",
        "Please consult your KVK / agriculture expert.",
      ],
      confidence: "Low",
      notes:
        "Demo response: unclear or non-plant inputs always downgrade to Low confidence.",
    };
  }

  const cropLower = crop.toLowerCase();
  if (locale === "hi") {
    const mapHi: Record<string, DiseaseDiagnosis> = {
      wheat: {
        possibleCondition: "संभावित पीला रतुआ या पत्ती धब्बा (Yellow Rust / Leaf Spot)",
        possibleCause:
          "नमी और ठंडे मौसम में फफूंद संक्रमण की संभावना हो सकती है।",
        whatToDo: [
          "खेत के 4–5 स्थानों पर निचली व ऊपरी पत्तियों का निरीक्षण करें।",
          "संक्रमण की पुष्टि के लिए नज़दीकी कृषि विज्ञान केंद्र (KVK) को पत्ती का नमूना दिखाएं।",
          "खेत में अधिक पानी जमा न होने दें और सिंचाई संतुलित रखें।",
        ],
        organicOptions: [
          "फसल की शुरुआती अवस्था में नीम-आधारित अर्क व ट्राइकोडर्मा का उपयोग KVK सलाह से किया जा सकता है।",
        ],
        chemicalOptions: [
          "ट्राईज़ोल (Triazole) या स्ट्रोबिल्यूरिन (Strobilurin) वर्ग के फफूंदनाशी — उत्पाद लेबल पढ़ें और केवीके (KVK) से पुष्टि करें।",
        ],
        riskAndSafety: [
          "हवा तेज़ होने पर छिड़काव न करें और हमेशा मास्क व दस्ताने पहनें।",
          "कटाई से पहले सुरक्षा अंतराल (Waiting period) के लिए उत्पाद लेबल अवश्य देखें।",
        ],
        confidence: "Medium",
        notes: "डेमो नमूना विश्लेषण — सटीक पहचान खेत व पत्ती की प्रत्यक्ष जांच पर निर्भर है।",
      },
      tomato: {
        possibleCondition: "संभावित अगेती झुलसा (Possible Early Blight)",
        possibleCause:
          "पत्तियों पर छल्लेदार भूरे धब्बे नमी और गर्म मौसम में फफूंद (Alternaria) से हो सकते हैं।",
        whatToDo: [
          "सबसे अधिक प्रभावित निचली पत्तियों को तोड़कर खेत से दूर नष्ट करें।",
          "सिंचाई जड़ के पास करें ताकि पत्तियाँ देर तक गीली न रहें।",
        ],
        organicOptions: [
          "नीम तेल और जैविक कल्चर (Trichoderma) का प्रयोग विशेषज्ञ की सलाह से करें।",
        ],
        chemicalOptions: [
          "कॉपर-आधारित (Copper) या डाइथियोकार्बामेट (Dithiocarbamate) फफूंदनाशी श्रेणी — उत्पाद लेबल पढ़ें और केवीके (KVK) से पुष्टि करें।",
        ],
        riskAndSafety: [
          "फल तुड़ाई से पहले सुरक्षा दिन (PHI) के लिए उत्पाद लेबल पढ़ें।",
          "बच्चों व पशुओं को उपचारित क्षेत्र से दूर रखें।",
        ],
        confidence: "Medium",
        notes: "डेमो नमूना विश्लेषण — केवल संकेतात्मक मार्गदर्शन।",
      },
    };

    return (
      mapHi[cropLower] ?? {
        possibleCondition: `${crop} में संभावित पत्ती धब्बा लक्षण (Possible Leaf Spot)`,
        possibleCause:
          "अधिक नमी, पोषक तत्व असंतुलन या शुरुआती फफूंद/जीवाणु संक्रमण हो सकता है।",
        whatToDo: [
          "प्रभावित पत्तियों को अलग से जांचें और नज़दीकी KVK विशेषज्ञ से पुष्टि करें।",
          "खेत में जल निकासी और पत्तियों के बीच हवा का बहाव ठीक रखें।",
        ],
        organicOptions: [
          "शुरुआती रोकथाम के लिए नीम आधारित जैविक विकल्प KVK की सलाह पर अपनाएं।",
        ],
        chemicalOptions: [
          "व्यापक-स्पेक्ट्रम फफूंदनाशी/जीवाणुनाशी श्रेणी — उत्पाद लेबल पढ़ें और केवीके (KVK) से पुष्टि करें।",
        ],
        riskAndSafety: [
          "दवा मिलाते समय सुरक्षा उपकरण पहनें और निर्धारित लेबल निर्देशों का पालन करें।",
        ],
        confidence: "Medium",
        notes: "डेमो नमूना विश्लेषण।",
      }
    );
  }

  const mapEn: Record<string, DiseaseDiagnosis> = {
    wheat: {
      possibleCondition: "Possible Yellow Rust / Leaf Blight symptom",
      possibleCause:
        "Cool, humid morning dew can favour fungal rust pustules or foliar blight spots.",
      whatToDo: [
        "Walk 4–5 spots in the field to check whether stripes appear on multiple plants.",
        "Take a sample leaf to your nearest KVK or agriculture officer for field confirmation.",
        "Avoid excess nitrogen top-dressing and keep drainage channels clear.",
      ],
      organicOptions: [
        "Preventive neem-based botanical formulations or Trichoderma bio-agents under KVK guidance.",
      ],
      chemicalOptions: [
        "Triazole or Strobilurin fungicide group — follow the product label and confirm with KVK.",
      ],
      riskAndSafety: [
        "Wear gloves and mask; avoid spraying during strong midday wind.",
        "Observe pre-harvest waiting periods stated on the product label.",
      ],
      confidence: "Medium",
      notes: "Demo sample guidance — field confirmation is required before spraying.",
    },
    tomato: {
      possibleCondition: "Possible Early Blight / Alternaria Leaf Spot",
      possibleCause:
        "Concentric dark-brown rings on older lower leaves may indicate fungal spotting in warm humid weather.",
      whatToDo: [
        "Remove heavily spotted lower leaves carefully and dispose away from the plot.",
        "Water near the root zone in the morning so foliage dries quickly.",
      ],
      organicOptions: [
        "Neem oil spray or Trichoderma-based biocontrol confirmed with local KVK.",
      ],
      chemicalOptions: [
        "Copper-based protectant or Dithiocarbamate fungicide category — follow the product label and confirm with KVK.",
      ],
      riskAndSafety: [
        "Respect the pre-harvest interval (PHI) printed on the container.",
        "Keep livestock and children away from freshly treated rows.",
      ],
      confidence: "Medium",
      notes: "Demo sample guidance — indicative only.",
    },
  };

  return (
    mapEn[cropLower] ?? {
      possibleCondition: `Possible foliar spot / stress symptoms (${crop})`,
      possibleCause:
        "Leaf discoloration may relate to fungal spotting, sap-sucking pests, or nutrient stress.",
      whatToDo: [
        "Inspect both sides of 5–10 leaves across the field.",
        "Confirm the exact issue with your nearest KVK or agriculture expert before treatment.",
      ],
      organicOptions: [
        "Neem-based bio-protectants or sticky traps for monitoring, guided by KVK.",
      ],
      chemicalOptions: [
        "Broad-spectrum protectant fungicide or targeted active-ingredient group — follow the product label and confirm with KVK.",
      ],
      riskAndSafety: [
        "Use protective gear while mixing or spraying and follow label precautions.",
      ],
      confidence: "Medium",
      notes: "Demo sample guidance — indicative only.",
    }
  );
}

/**
 * Provider adapter for crop leaf inspection.
 * Calls Gemini Vision via shared client when GEMINI_API_KEY is configured;
 * falls back cleanly to clearly flagged demo mode when unconfigured.
 * Images are passed inline in memory only and never stored anywhere.
 */
export async function analyzeCropLeaf(
  input: DiseaseRequest,
  fetchImpl?: typeof fetch
): Promise<DiseaseAnalysisResponse> {
  const forceLow = input.demoScenario === "low_confidence";

  if (!isGeminiConfigured() || forceLow) {
    const sample = buildDemoDiagnosis(input.crop, input.locale, forceLow);
    return {
      demo: true,
      provider: "demo",
      result: sanitizeDiseaseResult(sample, input.locale),
    };
  }

  const userPrompt = `Crop: ${input.crop}. Language locale: ${input.locale}. Inspect this leaf image carefully under the safety rules.`;
  const cleanBase64 = input.imageBase64.replace(/^data:[^;]+;base64,/, "").trim();

  const rawText = await callGeminiGenerateContent({
    systemInstruction: buildGroundedSystemInstruction({
      locale: input.locale,
      roleInstruction: DISEASE_ROLE_INSTRUCTION,
    }),
    contents: [
      {
        role: "user",
        parts: [
          { text: userPrompt },
          {
            inlineData: {
              mimeType: input.mimeType,
              data: cleanBase64,
            },
          },
        ],
      },
    ],
    temperature: 0.2,
    responseMimeType: "application/json",
    fetchImpl,
  });

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawText);
  } catch {
    throw new GeminiClientError("AI_ERROR", "AI_ERROR", 502);
  }

  const validated = DiseaseDiagnosisSchema.safeParse(parsedJson);
  if (!validated.success) {
    throw new GeminiClientError("AI_ERROR", "AI_ERROR", 502);
  }

  return {
    demo: false,
    provider: "gemini",
    result: sanitizeDiseaseResult(validated.data, input.locale),
  };
}
