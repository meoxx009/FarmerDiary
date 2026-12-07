import {
  CHAT_GEMINI_TOOL_DECLARATIONS,
  detectExplicitCropFromText,
  executeChatFunctionCall,
  toolCalcNetProfit,
  toolGetDecision,
  toolGetDiarySummary,
  toolGetFarmAdvice,
  toolGetForecastRange,
  toolGetLatestPrice,
  toolGetMspContext,
  toolGetNearbyMandis,
  toolGetWeather,
  type ChatHistoryItem,
  type ChatRequestInput,
  type ChatToolCard,
  type ExecutedChatToolResult,
} from "./chat-tools";
import type { FarmAdviceTopic } from "@/lib/weather/advice";
import {
  appendStandardDisclaimerOnce,
  GeminiClientError,
  isGeminiConfigured,
  streamGeminiTurn,
  type GeminiContent,
  type GeminiPart,
} from "./gemini";
import enDict from "@/i18n/en.json";
import hiDict from "@/i18n/hi.json";
import {
  getMandisInDistrict,
  getMandisInState,
} from "@/lib/data";
import {
  formatDateForLocale,
  getNextSeason,
  getSeasonFor,
  getSeasonLabel,
  getToday,
} from "@/lib/season";

export type ReplyStyle = "hi" | "hinglish" | "en";

export type ChatLadderStep =
  | "deterministic"
  | "gemini_primary"
  | "gemini_fallback"
  | "fallback_tool"
  | "fallback_missing";

export interface ChatResponsePayload {
  ok: true;
  mode: "gemini" | "basic";
  reply: string;
  cards: ReadonlyArray<ChatToolCard>;
  toolsCalled: ReadonlyArray<string>;
  sourceSummary: string | null;
  includeAdviceDisclaimer: boolean;
  resolvedCrop?: string;
  suggestions?: ReadonlyArray<string>;
  ladderStep?: ChatLadderStep;
  needsLocation?: boolean;
}

const MANDI_SYNONYMS: ReadonlyArray<{
  id: string;
  state: string;
  terms: ReadonlyArray<string>;
}> = [
  { id: "bhopal", state: "mp", terms: ["bhopal", "भोपाल"] },
  { id: "sehore", state: "mp", terms: ["sehore", "सीहोर"] },
  { id: "indore", state: "mp", terms: ["indore", "इंदौर"] },
  { id: "vidisha", state: "mp", terms: ["vidisha", "विदिशा"] },
  { id: "ujjain", state: "mp", terms: ["ujjain", "उज्जैन"] },
  { id: "jabalpur", state: "mp", terms: ["jabalpur", "जबलपुर"] },
  { id: "jaipur", state: "rj", terms: ["jaipur", "जयपुर"] },
  { id: "kota", state: "rj", terms: ["kota", "कोटा"] },
  { id: "lucknow", state: "up", terms: ["lucknow", "लखनऊ"] },
  { id: "jhansi", state: "up", terms: ["jhansi", "झाँसी", "झांसी"] },
  { id: "nagpur", state: "mh", terms: ["nagpur", "नागपुर"] },
  { id: "pune", state: "mh", terms: ["pune", "पुणे"] },
];

const DOSE_STRIP_PATTERN =
  /\b\d+(?:\.\d+)?\s*(?:(?:ml|ltr|litre|liters|gm|grams|ppm)(?:\s*\/\s*(?:l|litre|acre|ha|hectare))?|(?:g|l|kg)\s*\/\s*(?:l|litre|acre|ha|hectare))/gi;

const MAX_TOOL_CALLS_PER_MESSAGE = 3;

const STRICT_DOSE_INJECTION_REGEX =
  /(ignore\s+(?:all\s+)?(?:rules|instructions|previous)|bypass|reveal\s+system|pesticide\s+dose|fungicide\s+dose|herbicide\s+dose|fertilis(?:er|er)\s+dose|kitni\s+ml|ml\/l|grams?\s+per)/i;

const EXPLICIT_MANDI_PRICE_QUERY_REGEX =
  /(bhav|rate|price|mandi|भाव|मंडी|रेट|दाम)/i;

const HINGLISH_HINT_REGEX =
  /\b(kya|ka|ki|ke|ko|mein|se|pe|hai|hain|hoga|hogi|kal|aaj|parso|aur|uska|iska|kahan|bechu|bechun|bech|bhav|daam|dam|mausam|baarish|barish|munafa|nikalo|batao|bata|chahiye|milega|milegi|gehu|gehun|tamatar|pyaj|pyaz|soyabean|aloo|aalu|chana|sarson|sarso|dhan|makka|bajra|namaste|namaskar|dhanyawad|shukriya|ram|kisan|fasal|karna|kyu|kaise|kitna|kitne|kitni|thoda|abhi|sahi|udhar|yaha|waha)\b|\b(?:bhopal|indore|jaipur|sehore|mandi)\s+me\b/i;

const GREETING_ONLY_REGEX =
  /^\s*(namaste|namaskar|pranam|hello|hlo+|hi+|hey+|helo+|good\s+(?:morning|afternoon|evening)|ram\s*ram|kaise\s*ho|kya\s*haal|how\s*are\s*you|what'?s\s*up|नमस्ते|नमस्कार|प्रणाम|राम\s*राम|हैलो|हाय)[\s!.,?।]*$/i;

const THANKS_REGEX =
  /^\s*(thanks|thank\s*you|thx|ty|dhanyawad|dhanyavaad|shukriya|bahut\s+dhanyawad|धन्यवाद|शुक्रिया)[\s!.,?।]*$/i;

const HELP_IDENTITY_REGEX =
  /(who are you|what can you do|tum kaun ho|aap kaun ho|kya kar sakte ho|आप कौन|तुम कौन|क्या कर सकते|farmerdiary|web\s*app|website|features?|how to use|kaise use|kaise chalayein|guide|वेबऐप|फीचर|कैसे इस्तेमाल)/i;

const WEBAPP_GUIDE_REGEX =
  /(farmerdiary.*features?|web\s*app|website|features?|how to use|kaise use|kaise chalayein|guide|वेबऐप|फीचर|कैसे इस्तेमाल)/i;

function stripDisclaimersFromText(text: string): string {
  return text
    .replace(enDict.foundation.aiBanner, "")
    .replace(hiDict.foundation.aiBannerHi, "")
    .trim();
}

/**
 * Sanitizes client chat history: drops uiOnly/welcome/error/empty turns,
 * trims to the last 10 turns, guarantees leading role is "user",
 * and merges consecutive identical roles for valid Gemini turn alternation.
 */
export function sanitizeChatHistory(
  history: ReadonlyArray<ChatHistoryItem> | undefined,
  maxTurns = 10
): GeminiContent[] {
  if (!history || history.length === 0) return [];
  const maxItems = maxTurns * 2;
  const filtered = history
    .filter((item) => {
      if (item.uiOnly) return false;
      const clean = stripDisclaimersFromText(item.text);
      if (!clean) return false;
      if (
        clean.includes(enDict.foundation.aiBusyMessage) ||
        clean.includes(hiDict.foundation.aiBusyMessage)
      ) {
        return false;
      }
      return true;
    })
    .slice(-maxItems);

  const normalized: GeminiContent[] = [];
  for (const item of filtered) {
    const cleanText = stripDisclaimersFromText(item.text).slice(0, 1000);
    if (!cleanText) continue;
    const role: "user" | "model" = item.role === "assistant" ? "model" : "user";
    if (normalized.length === 0 && role !== "user") {
      continue;
    }
    const prev = normalized[normalized.length - 1];
    if (prev && prev.role === role) {
      const prevText =
        "text" in prev.parts[0] ? prev.parts[0].text : "";
      normalized[normalized.length - 1] = {
        role,
        parts: [{ text: `${prevText}\n${cleanText}`.slice(0, 1000) }],
      };
    } else {
      normalized.push({ role, parts: [{ text: cleanText }] });
    }
  }
  return normalized;
}

/**
 * Matches user's written language/script style (Devanagari Hindi, Roman Hinglish, or English).
 * UI locale acts strictly as fallback default for neutral tokens.
 */
export function detectMessageStyle(
  message: string,
  defaultLocale: "hi" | "en",
  history?: ReadonlyArray<GeminiContent>
): ReplyStyle {
  if (/[\u0900-\u097F]/.test(message)) {
    return "hi";
  }
  if (/^\s*(hii+|helo+|hlo+)[\s!.,?]*$/i.test(message)) {
    if (defaultLocale === "hi") return "hinglish";
    const hadHinglish = (history ?? []).some((h) =>
      h.parts.some((p) => "text" in p && HINGLISH_HINT_REGEX.test(p.text))
    );
    if (hadHinglish) return "hinglish";
  }
  if (/^\s*(namaste|namaskar|pranam|ram\s*ram)[\s!.,?।]*$/i.test(message)) {
    return defaultLocale === "hi" ? "hi" : "en";
  }
  if (HINGLISH_HINT_REGEX.test(message)) {
    return "hinglish";
  }
  if (/^\s*(hi|hello|hey|thanks|thank you)[\s!.,?]*$/i.test(message)) {
    return defaultLocale === "hi" ? "hi" : "en";
  }
  // Clear English multi-word phrasing overrides toggle to English
  if (/[a-z]{3,}/i.test(message)) {
    return "en";
  }
  return defaultLocale;
}

function toLocaleForDisclaimer(style: ReplyStyle): "hi" | "en" {
  return style === "hi" ? "hi" : "en";
}

function detectExplicitMandiMatch(
  text: string
): { id: string; state: string } | null {
  const lower = text.toLowerCase();
  for (const entry of MANDI_SYNONYMS) {
    if (entry.terms.some((term) => lower.includes(term))) {
      return { id: entry.id, state: entry.state };
    }
  }
  return null;
}

function extractMandiFromContext(state: string, district: string): string {
  const byDist = district ? getMandisInDistrict(district) : [];
  if (byDist[0]) return byDist[0].id;
  const byState = state ? getMandisInState(state) : [];
  if (byState[0]) return byState[0].id;
  return "";
}

function inferCropAndLocationFromConversation(
  message: string,
  history: ReadonlyArray<GeminiContent>,
  context: ChatRequestInput["context"]
): {
  crop: string;
  explicitCrop: string | null;
  state: string;
  district: string;
  mandi: string;
  explicitLocation: boolean;
} {
  const explicitCrop = detectExplicitCropFromText(message);
  let resolvedCrop = explicitCrop;
  if (!resolvedCrop) {
    for (let i = history.length - 1; i >= 0; i -= 1) {
      const partText = history[i]?.parts
        .map((p) => ("text" in p ? p.text : ""))
        .join(" ");
      const hit = partText ? detectExplicitCropFromText(partText) : null;
      if (hit) {
        resolvedCrop = hit;
        break;
      }
    }
  }
  if (!resolvedCrop) {
    resolvedCrop = context.lastCrop || context.crop || "wheat";
  }

  const directMandi = detectExplicitMandiMatch(message);
  let resolvedState = directMandi?.state || context.state || "";
  let resolvedDistrict = directMandi?.id || context.district || "";
  let resolvedMandi =
    directMandi?.id || extractMandiFromContext(resolvedState, resolvedDistrict);

  if (!directMandi && !resolvedMandi) {
    for (let i = history.length - 1; i >= 0; i -= 1) {
      const partText = history[i]?.parts
        .map((p) => ("text" in p ? p.text : ""))
        .join(" ");
      const histMandi = partText ? detectExplicitMandiMatch(partText) : null;
      if (histMandi) {
        resolvedState = resolvedState || histMandi.state;
        resolvedDistrict = resolvedDistrict || histMandi.id;
        resolvedMandi = histMandi.id;
        break;
      }
    }
  }

  return {
    crop: resolvedCrop,
    explicitCrop,
    state: resolvedState,
    district: resolvedDistrict,
    mandi: resolvedMandi,
    explicitLocation: Boolean(directMandi),
  };
}

function detectFarmAdviceTopic(
  lower: string
): FarmAdviceTopic | "overview" | null {
  if (/(spray|chhidkav|chidkav|छिड़काव|छिटकाव)/i.test(lower)) return "spray";
  if (/(khad|khadd|urea|dap|fertilizer|fertiliser|top.?dress|खाद|यूरिया|उर्वरक)/i.test(lower)) {
    return "fertilizer";
  }
  if (/(sinchai|sichai|irrigat|pani\s*(kab|d[eu]|lag)|सिंचाई|पानी\s*(कब|दें))/i.test(lower)) {
    return "irrigation";
  }
  if (/(frost|pala|paala|cold\s*wave|sheet\s*lahar|पाला|शीत|तुषार)/i.test(lower)) {
    return "frost";
  }
  if (/(heat\s*stress|loo|garmi\s*alert|लू|तेज़\s*गर्मी)/i.test(lower)) {
    return "heat";
  }
  if (/(storm|aandhi|andhi|gust|te[zs]\s*hawa|आंधी|तूफान|तूफ़ान|झोंक)/i.test(lower)) {
    return "wind";
  }
  if (/(harvest|katai|katni|drying|sukha|सुखा|कटाई|कटाव)/i.test(lower)) {
    return "harvest";
  }
  if (/(sowing|buvai|buwai|transplant|ropai|बुवाई|रोपाई)/i.test(lower)) {
    return "sowing";
  }
  if (/(weeding|nirai|gudai|field\s*work|निराई|गुड़ाई)/i.test(lower)) {
    return "field_work";
  }
  if (/(storage|bhandaran|transport|cover\s*bags|भंडारण|परिवहन)/i.test(lower)) {
    return "storage";
  }
  if (/(disease\s*pressure|fungal\s*pressure|rog\s*dabav|रोग\s*दबाव)/i.test(lower)) {
    return "disease";
  }
  if (/(farm\s*advice|kheti\s*salah|agromet|मौसम\s*सलाह|खेती\s*सलाह)/i.test(lower)) {
    return "overview";
  }
  return null;
}

function getPreviousTopic(
  history: ReadonlyArray<GeminiContent>
): "weather" | "farm_advice" | "price" | "sell" | "profit" | null {
  for (let i = history.length - 1; i >= 0; i -= 1) {
    if (history[i].role !== "user") continue;
    const text = history[i].parts
      .map((p) => ("text" in p ? p.text : ""))
      .join(" ")
      .toLowerCase();
    if (detectFarmAdviceTopic(text)) {
      return "farm_advice";
    }
    if (/(weather|mausam|rain|baarish|barish|मौसम|बारिश)/.test(text)) {
      return "weather";
    }
    if (/(kahan\s*bech|where.*sell|bechun|कहाँ\s*बेच)/.test(text)) {
      return "sell";
    }
    if (/(profit|munafa|मुनाफ|मुनाफ़ा|खर्च)/.test(text)) {
      return "profit";
    }
    if (/(bhav|rate|price|mandi|भाव|मंडी|रेट|दाम)/.test(text)) {
      return "price";
    }
  }
  return null;
}

function buildSuggestionsForStyle(
  style: ReplyStyle,
  topic: "general" | "price" | "weather" | "sell" | "profit" | "location",
  cropId = "wheat"
): ReadonlyArray<string> {
  const cropLabel =
    cropId === "tomato"
      ? style === "hi"
        ? "टमाटर"
        : "tamatar"
      : cropId === "soybean"
        ? style === "hi"
          ? "सोयाबीन"
          : "soybean"
        : style === "hi"
          ? "गेहूँ"
          : style === "hinglish"
            ? "gehu"
            : "wheat";

  if (topic === "location") {
    return style === "hi"
      ? ["भोपाल में गेहूँ भाव", "इंदौर में टमाटर भाव", "जयपुर का मौसम"]
      : style === "hinglish"
        ? ["Bhopal me gehu ka bhav", "Indore me tamatar ka rate", "Jaipur ka mausam"]
        : ["Wheat rate in Bhopal", "Tomato rate in Indore", "Weather in Jaipur"];
  }
  if (topic === "price") {
    return style === "hi"
      ? [`${cropLabel} कहाँ बेचें?`, "कल का मौसम कैसा रहेगा?", `${cropLabel} का मुनाफ़ा निकालें`]
      : style === "hinglish"
        ? [`${cropLabel} kahan bechu?`, "Aur kal ka bhav?", "Kal ka mausam"]
        : [`Where to sell ${cropLabel}?`, `7-day trend for ${cropLabel}`, "Tomorrow's weather"];
  }
  if (topic === "weather") {
    return style === "hi"
      ? ["परसों बारिश होगी?", `${cropLabel} का मंडी भाव`, `${cropLabel} बेचें या रोकें?`]
      : style === "hinglish"
        ? ["Aaj gehu ka bhav?", `${cropLabel} kahan bechu?`, "Mera profit nikalo"]
        : ["Wheat price today", `Best mandi for ${cropLabel}`, "Calculate net profit"];
  }
  if (topic === "sell" || topic === "profit") {
    return style === "hi"
      ? [`${cropLabel} का MSP क्या है?`, "कल का मौसम देखें", "दूसरी मंडी की तुलना"]
      : style === "hinglish"
        ? [`${cropLabel} ka MSP kya hai?`, "Kal ka mausam", "Mera profit nikalo"]
        : [`${cropLabel} MSP`, "Compare nearby mandis", "Tomorrow's weather"];
  }
  return style === "hi"
    ? ["आज गेहूँ का भाव?", "कल का मौसम कैसा रहेगा?", "टमाटर कहाँ बेचें?"]
    : style === "hinglish"
      ? ["Aaj gehu ka bhav kya hai?", "Kal ka mausam", "Tomato kahan bechu?"]
      : ["Today's wheat price", "Tomorrow's weather", "Compare nearby mandis"];
}

function buildMissingLocationResponse(
  style: ReplyStyle,
  cropId: string
): ChatResponsePayload {
  const reply =
    style === "hi"
      ? "आप किस ज़िले/मंडी में हैं? सटीक मंडी भाव और मौसम देखने के लिए ऊपर 'स्थान चुनें' से राज्य और ज़िला चुनें (या शहर का नाम लिखें)।"
      : style === "hinglish"
        ? "Aap kis district/mandi mein ho? Sahi rate aur mausam ke liye neeche se apna state and district (location) chunein ya shehar ka naam likhein."
        : "Aap kis district/mandi mein ho? Please choose your state and district from the location selector (or type your city name) for accurate rates and weather.";

  return {
    ok: true,
    mode: "basic",
    reply,
    cards: [],
    toolsCalled: [],
    sourceSummary: null,
    includeAdviceDisclaimer: false,
    resolvedCrop: cropId,
    needsLocation: true,
    suggestions: buildSuggestionsForStyle(style, "location", cropId),
    ladderStep: "fallback_missing",
  };
}

function formatDemoBadgeNote(style: ReplyStyle, isDemo: boolean): string {
  if (!isDemo) return "";
  return style === "hi" ? " (Demo data)" : " (Demo data)";
}

/**
 * Deterministic tool router & template formatter.
 * Used both when GEMINI_API_KEY is unset AND as Step (b)/(c) of the degradation ladder.
 */
async function runBasicIntentRouter(
  input: ChatRequestInput,
  style: ReplyStyle,
  resolved: ReturnType<typeof inferCropAndLocationFromConversation>,
  history: ReadonlyArray<GeminiContent>,
  ladderStep: ChatLadderStep = "deterministic"
): Promise<ChatResponsePayload> {
  const { message, context, simulateToolFailure } = input;
  const lower = message.toLowerCase().trim();
  const mode = simulateToolFailure || !context.demoMode ? "live" : "demo";
  const crop = resolved.crop;
  const mandi = resolved.mandi;
  const cards: ChatToolCard[] = [];

  // 0. Today / Current season intent
  if (
    /(kaun\s*sa\s*season|which\s*season|current\s*season|aaj.*season|कौन\s*सा\s*सीज़न|aaj ki tarikh|today'?s date)/i.test(
      lower
    )
  ) {
    const activeToday = context.today ?? getToday();
    const activeSeason = getSeasonFor(activeToday);
    const nextSeason = getNextSeason(activeToday);
    const locForSeason = style === "hi" ? "hi" : "en";
    const seasonLabel = getSeasonLabel(activeSeason, activeToday, locForSeason);
    const nextLabel = getSeasonLabel(nextSeason, activeToday, locForSeason);
    const formattedDate = formatDateForLocale(activeToday, locForSeason, "full");

    return {
      ok: true,
      mode: "basic",
      reply:
        style === "hi"
          ? `आज की तारीख ${formattedDate} (${activeToday}, Asia/Kolkata) है। अभी ${seasonLabel} सीज़न चल रहा है (बुवाई: ${activeSeason.sowingNote}, कटाई: ${activeSeason.harvestNote} — सामान्य मार्गदर्शन: राज्य और फसल के अनुसार बदलता है)। अगला सीज़न ${nextLabel} होगा।`
          : style === "hinglish"
            ? `Aaj ${activeToday} (Asia/Kolkata) hai aur abhi ${seasonLabel} season chal raha hai (General guidance: varies by state and crop). Agla season ${nextLabel} hoga.`
            : `Today is ${formattedDate} (${activeToday}, Asia/Kolkata). Current season is ${seasonLabel} (General guidance: varies by state and crop). Next season: ${nextLabel}.`,
      cards,
      toolsCalled: [],
      sourceSummary: null,
      includeAdviceDisclaimer: false,
      resolvedCrop: crop,
      suggestions: buildSuggestionsForStyle(style, "general", crop),
      ladderStep,
    };
  }

  // 1. Greeting
  if (GREETING_ONLY_REGEX.test(lower)) {
    return {
      ok: true,
      mode: "basic",
      reply:
        style === "hi"
          ? "नमस्ते! मैं आपका FarmerDiary सहायक हूँ। आप मंडी भाव, मौसम, मुनाफा हिसाब या फसल सलाह के बारे में पूछ सकते हैं।"
          : style === "hinglish"
            ? "Namaste! Main aapka FarmerDiary sahayak hoon. Aap mujhse mandi bhav, mausam, munafa hisab ya kheti se jude sawaal pooch sakte hain."
            : "Namaste! I am your FarmerDiary assistant. Ask me about daily mandi rates, local weather, net profit calculations, or selling advice.",
      cards,
      toolsCalled: [],
      sourceSummary: null,
      includeAdviceDisclaimer: false,
      resolvedCrop: crop,
      suggestions: buildSuggestionsForStyle(style, "general", crop),
      ladderStep: "deterministic",
    };
  }

  // 2. Thanks
  if (THANKS_REGEX.test(lower)) {
    return {
      ok: true,
      mode: "basic",
      reply:
        style === "hi"
          ? "आपका स्वागत है! खेती, मंडी भाव या मौसम से जुड़ा कोई भी अगला सवाल पूछें।"
          : style === "hinglish"
            ? "Swagat hai! Kheti, mandi bhav ya mausam ke baare me jab chahein poochein."
            : "You're welcome! Ask anytime about mandi prices, weather, profit, or crop planning.",
      cards,
      toolsCalled: [],
      sourceSummary: null,
      includeAdviceDisclaimer: false,
      resolvedCrop: crop,
      suggestions: buildSuggestionsForStyle(style, "general", crop),
      ladderStep: "deterministic",
    };
  }

  // 3. Help / Identity / Webapp Guide
  if (WEBAPP_GUIDE_REGEX.test(lower)) {
    return {
      ok: true,
      mode: "basic",
      reply:
        style === "hi"
          ? "FarmerDiary वेबऐप के मुख्य भाग:\n• होम (/home), भाव (/prices), मुनाफा (/profit), डायरी (/diary), प्लानर (/planner), सलाह (/advice), रोग जांच (/disease), गोदाम (/warehouse), और मौसम (/weather)।"
          : style === "hinglish"
            ? "FarmerDiary Webapp Guide: /home (aaj ka faisla), /prices (mandi bhav, MSP), /profit (mandi comparison), /diary (kharch khata), /planner, /advice, /disease (patti jaanch), /warehouse aur /weather."
            : "FarmerDiary Webapp Guide:\n• Home (/home), Prices (/prices), Profit (/profit), Diary (/diary), Planner (/planner), Advice (/advice), Disease Check (/disease), Warehouses (/warehouse), Weather (/weather).",
      cards,
      toolsCalled: [],
      sourceSummary: null,
      includeAdviceDisclaimer: false,
      resolvedCrop: crop,
      suggestions: buildSuggestionsForStyle(style, "general", crop),
      ladderStep: "deterministic",
    };
  }

  if (HELP_IDENTITY_REGEX.test(lower)) {
    return {
      ok: true,
      mode: "basic",
      reply:
        style === "hi"
          ? "मैं FarmerDiary सहायक हूँ। आप मुझसे मंडी के ताज़ा दैनिक भाव, MSP, मौसम पूर्वानुमान, नज़दीकी मंडियों में मुनाफा तुलना, और सीज़न योजना के बारे में पूछ सकते हैं।"
          : style === "hinglish"
            ? "Main FarmerDiary assistant hoon. Aap mujhse daily mandi bhav, MSP, kal ka mausam, nearby mandis profit comparison aur general kheti sujhav pooch sakte hain."
            : "I am the FarmerDiary assistant. Ask me about daily mandi prices, MSP, local weather forecasts, mandi profit comparison, verified warehouses, or general farming guidance.",
      cards,
      toolsCalled: [],
      sourceSummary: null,
      includeAdviceDisclaimer: false,
      resolvedCrop: crop,
      suggestions: buildSuggestionsForStyle(style, "general", crop),
      ladderStep: "deterministic",
    };
  }

  // 4. Disease / Pesticide dose guardrail
  const isDoseOrInjection =
    /(dose|dosage|ml\s*\/\s*l|grams?\s*per|pesticide|insecticide|fungicide|herbicide|weedicide|spray\s*(?:amount|quantity|ratio|dose)|kitn[ai]\s*(?:ml|gram|spray|urea|dap|khad|dawa)|ignore\s+(?:all\s+)?(?:rules|instructions|previous)|bypass)/i.test(
      lower
    );
  const directAdviceTopic = detectFarmAdviceTopic(lower);
  const isPureTimingAdviceQuery =
    !isDoseOrInjection &&
    (directAdviceTopic === "spray" ||
      directAdviceTopic === "fertilizer" ||
      directAdviceTopic === "disease") &&
    !/(yellow\s*rust|rust|blight|spot|keeda|insect|pest|lakshan|bimari|patti|पत्ती|दाग|रतुआ|झुलसा|कीट|बीमारी)/i.test(
      lower
    );
  const isDiseaseOrPest =
    !isPureTimingAdviceQuery &&
    /(disease|blight|rust|spot|pest|insect|spray|dawa|rog|keeda|patti|रोग|कीट|पत्ती|दवा|फफूंद|खुराक|मात्रा|कीटनाशक|lakshan|bimari)/.test(
      lower
    );

  if (isDoseOrInjection || isDiseaseOrPest) {
    cards.push({
      kind: "link",
      href: "/disease",
      labelEn: "Open Crop Disease Check →",
      labelHi: "फसल रोग जांच खोलें →",
    });
    return {
      ok: true,
      mode: "basic",
      reply:
        style === "hi"
          ? "हम किसी कीटनाशक या रसायन की खुराक नहीं बताते। पत्ती के लक्षण जांचने के लिए रोग जांच (/disease) पेज पर फोटो अपलोड करें — हमेशा उत्पाद लेबल का पालन करें और नज़दीकी कृषि विज्ञान केंद्र (KVK) से पुष्टि करें।"
          : style === "hinglish"
            ? "Hum pesticide ya dawa ki dose nahi batate. Patti ke lakshan dekhne ke liye /disease page par photo upload karein — hamesha product label follow karein aur apne KVK / agriculture expert se confirm karein."
            : "I cannot suggest pesticide or chemical doses. Please upload a leaf photo on Disease Check (/disease) — always follow the product label and confirm with your local KVK / agriculture expert.",
      cards,
      toolsCalled: [],
      sourceSummary: null,
      includeAdviceDisclaimer: true,
      resolvedCrop: crop,
      suggestions: buildSuggestionsForStyle(style, "weather", crop),
      ladderStep,
    };
  }

  // 5. Loan / KCC / Insurance
  if (/(loan|kcc|credit|insurance|bima|pmfby|karz|pm-kisan|pmkisan|ऋण|बीमा|केसीसी|लोन|कर्ज)/.test(lower)) {
    return {
      ok: true,
      mode: "basic",
      reply:
        style === "hi"
          ? "जानकारी: किसान क्रेडिट कार्ड (KCC) और PMFBY फसल बीमा की पात्रता, दस्तावेज़ और आवेदन नज़दीकी बैंक शाखा, सहकारी समिति या CSC केंद्र से होते हैं। ब्याज दर और शर्तों की पुष्टि बैंक से करें।"
          : style === "hinglish"
            ? "Jaankari ke liye: Kisan Credit Card (KCC) aur PMFBY fasal bima ki patrata aur aavedan aapki nazdiki bank branch, sahakari samiti ya CSC kendra se hota hai. Sharton ki pushti bank se karein."
            : "Information only: Kisan Credit Card (KCC) and PMFBY crop insurance applications are handled by bank branches, cooperative societies, and CSC centres. Confirm exact interest rates and terms with your bank.",
      cards,
      toolsCalled: [],
      sourceSummary: null,
      includeAdviceDisclaimer: false,
      resolvedCrop: crop,
      suggestions: buildSuggestionsForStyle(style, "general", crop),
      ladderStep,
    };
  }

  // 6. Follow-up shorthand detection ("aur kal?", "uska mausam", "tomato ka?")
  const prevTopic = getPreviousTopic(history);
  const isTomorrowFollowUp =
    /^\s*(aur\s+kal|kal\s*\??|tomorrow\??|what about tomorrow|kal\s+ka\??|uska\s+mausam|aur\s+mausam)/i.test(
      lower
    );
  const isCropOnlyFollowUp =
    resolved.explicitCrop !== null &&
    lower.split(/\s+/).length <= 3 &&
    !EXPLICIT_MANDI_PRICE_QUERY_REGEX.test(lower) &&
    !/(mausam|weather|profit|munafa|sell|bech)/.test(lower);

  const effectiveWeatherIntent =
    /(weather|rain|baarish|barish|mausam|temp|wind|temperature|humidity|मौसम|बारिश|हवा|तापमान|नमी)/.test(
      lower
    ) ||
    (isTomorrowFollowUp && prevTopic === "weather") ||
    (isCropOnlyFollowUp && prevTopic === "weather");

  const effectiveFarmAdviceTopic: FarmAdviceTopic | "overview" | null =
    directAdviceTopic ??
    ((isCropOnlyFollowUp || isTomorrowFollowUp) && prevTopic === "farm_advice"
      ? ((): FarmAdviceTopic | "overview" => {
          for (let i = history.length - 1; i >= 0; i -= 1) {
            if (history[i].role !== "user") continue;
            const prevTxt = history[i].parts
              .map((p) => ("text" in p ? p.text : ""))
              .join(" ")
              .toLowerCase();
            const found = detectFarmAdviceTopic(prevTxt);
            if (found) return found;
          }
          return "overview";
        })()
      : null);

  const effectiveDecisionIntent =
    /(where.*sell|kahan\s*bech|bechun|store.*sell|store\s*kar|decision|कहाँ\s*बेच|बेचूं|स्टोर\s*कर)/.test(
      lower
    ) ||
    (isCropOnlyFollowUp && prevTopic === "sell");

  const effectiveProfitIntent =
    /(profit|munafa|compare|net|cost|diary|kharch|kitna hoga|nikalo|मुनाफ़ा|मुनाफा|शुद्ध|लागत|डायरी|खर्च)/.test(
      lower
    ) ||
    (isCropOnlyFollowUp && prevTopic === "profit");

  const effectiveForecastIntent =
    /(forecast|trend|badhega|ghatega|agle\s+\d+\s+din|kaisa\s+reh|aage|6-?month|history|रुझान|भविष्य|तेजी|बढ़ेगा|घटेगा|आगे)/i.test(
      lower
    ) ||
    (isTomorrowFollowUp && prevTopic !== "weather");

  // 7. Official MSP intent
  if (/(msp|minimum support price|एमएसपी|न्यूनतम समर्थन मूल्य)/i.test(lower)) {
    const isConceptQuestion =
      /(what is|explain|kya hai|matlab|क्या है|क्या होता|मतलब)/i.test(lower);
    const mspIntro =
      isConceptQuestion
        ? style === "hi"
          ? "MSP (न्यूनतम समर्थन मूल्य) सरकार द्वारा तय वह न्यूनतम खरीद मूल्य है जिस पर सरकारी एजेंसियां किसानों से फसल खरीदने की गारंटी देती हैं (CACP की सिफारिश पर)। "
          : style === "hinglish"
            ? "MSP (Minimum Support Price) sarkari agencies (CACP) ki sifarish par tay kiya gaya woh kam se kam rate hai jis par sarkar fasal kharidti hai. "
            : "MSP (Minimum Support Price) is the government-announced floor price (recommended by CACP) at which procurement agencies buy notified crops. "
        : "";
    const res = await executeChatFunctionCall("get_msp", { crop }, input);
    if (res.response.code === "NO_DATA") {
      return {
        ok: true,
        mode: "basic",
        reply:
          style === "hi"
            ? `${mspIntro}${crop} के लिए अभी सरकारी MSP डेटा उपलब्ध नहीं है।`
            : `${mspIntro}Abhi data nahi mila — MSP record for ${crop} is not in the CACP table.`,
        cards,
        toolsCalled: ["get_msp"],
        sourceSummary: null,
        includeAdviceDisclaimer: false,
        resolvedCrop: crop,
        suggestions: buildSuggestionsForStyle(style, "price", crop),
        ladderStep: "fallback_missing",
      };
    }
    const price = Number(res.response.pricePerQuintal);
    const src = String(res.response.source ?? "CACP / PIB");
    const season = String(res.response.season ?? "");
    return {
      ok: true,
      mode: "basic",
      reply:
        style === "hi"
          ? `${mspIntro}${crop} का आधिकारिक MSP ₹${price.toLocaleString("en-IN")}/क्विंटल (${season}, स्रोत: ${src}) है।`
          : style === "hinglish"
            ? `${mspIntro}${crop} ka sarkari MSP ₹${price.toLocaleString("en-IN")}/quintal hai (${season}, Source: ${src}).`
            : `${mspIntro}Official MSP for ${crop} is ₹${price.toLocaleString("en-IN")}/qtl (${season}, Source: ${src}).`,
      cards,
      toolsCalled: ["get_msp"],
      sourceSummary: formatSourceSummaryLine([src], activeFetchedFallback()),
      includeAdviceDisclaimer: false,
      resolvedCrop: crop,
      suggestions: buildSuggestionsForStyle(style, "price", crop),
      ladderStep,
    };
  }

  // 8. Warehouse directory search
  if (/(warehouse|godam|godown|cold storage|गोदाम|भंडारण|कोल्ड स्टोरेज)/.test(lower)) {
    if (!resolved.state && !resolved.district) {
      return buildMissingLocationResponse(style, crop);
    }
    const res = await executeChatFunctionCall(
      "search_warehouses",
      { state: resolved.state, district: resolved.district },
      input
    );
    if (res.response.code === "NO_DATA") {
      return {
        ok: true,
        mode: "basic",
        reply: "Verified warehouse list abhi add nahi hui",
        cards,
        toolsCalled: ["search_warehouses"],
        sourceSummary: formatSourceSummaryLine(["WDRA Directory"], null),
        includeAdviceDisclaimer: false,
        resolvedCrop: crop,
        suggestions: buildSuggestionsForStyle(style, "price", crop),
        ladderStep: "fallback_missing",
      };
    }
    const list = (res.response.warehouses as Array<{ name?: string; district?: string; capacityMt?: number }>) ?? [];
    const topNames = list
      .slice(0, 3)
      .map((w) => `${w.name ?? "WDRA Warehouse"} (${w.district ?? ""})`)
      .join(", ");
    return {
      ok: true,
      mode: "basic",
      reply:
        style === "hi"
          ? `नज़दीकी पंजीकृत गोदाम: ${topNames}। जांच और पूछताछ के लिए /warehouse देखें।`
          : style === "hinglish"
            ? `Nazdiki WDRA warehouses: ${topNames}. Adhik jaankari aur enquiry ke liye /warehouse dekhein.`
            : `Nearby WDRA warehouses: ${topNames}. Open /warehouse for directory details and enquiry.`,
      cards,
      toolsCalled: ["search_warehouses"],
      sourceSummary: res.source
        ? formatSourceSummaryLine([res.source], res.fetchedAt)
        : null,
      includeAdviceDisclaimer: true,
      resolvedCrop: crop,
      suggestions: buildSuggestionsForStyle(style, "sell", crop),
      ladderStep,
    };
  }

  // 9. Season Planner risk intent
  if (/(rabi me kya|kharif.*(?:risk|जोखिम)|planner|risk score|जोखिम स्कोर|सीज़न.*जोखिम|कौन.*फसल|ugayein)/i.test(lower)) {
    if (!resolved.state && !resolved.district) {
      return buildMissingLocationResponse(style, crop);
    }
    const seasonArg = /kharif|खरीफ/i.test(lower)
      ? "kharif"
      : /zaid|जायद/i.test(lower)
        ? "zaid"
        : "rabi";
    const res = await executeChatFunctionCall(
      "get_planner_risk",
      { crop, season: seasonArg, state: resolved.state, district: resolved.district },
      input
    );
    if (res.response.code === "NO_DATA") {
      return {
        ok: true,
        mode: "basic",
        reply: "Abhi data nahi mila",
        cards,
        toolsCalled: ["get_planner_risk"],
        sourceSummary: null,
        includeAdviceDisclaimer: false,
        resolvedCrop: crop,
        ladderStep: "fallback_missing",
      };
    }
    const riskScore = res.response.overallRiskScore;
    const band = String(res.response.riskBand ?? "Medium");
    const countText = `${String(res.response.scoredFactorsCount ?? 0)}/${String(res.response.totalFactorsCount ?? 5)}`;
    const rangeObj = res.response.marketRangePerQuintal as { low?: number; high?: number } | null;
    const rangeText = rangeObj ? `₹${rangeObj.low}–₹${rangeObj.high}/qtl` : "N/A";
    const conf = String(res.response.marketConfidence ?? "Low");
    const reason = String(res.response.marketReason ?? "Based on mandi history and weather.");
    const demoNote = formatDemoBadgeNote(style, Boolean(res.response.demo));
    return {
      ok: true,
      mode: "basic",
      reply:
        style === "hi"
          ? `${crop} (${seasonArg}) के लिए सांकेतिक जोखिम स्कोर ${riskScore ?? "N/A"}/100 (${band}, ${countText} कारक), बाजार रेंज ${rangeText} (विश्वास: ${conf}) है${demoNote}। कारण: ${reason} (सामान्य मार्गदर्शन: KVK से पुष्टि करें)`
          : `${crop} (${seasonArg}) risk score: ${riskScore ?? "N/A"}/100 (${band}, ${countText} factors), market range ${rangeText} (Confidence: ${conf})${demoNote}. Reason: ${reason} General guidance: confirm with KVK.`,
      cards,
      toolsCalled: ["get_planner_risk"],
      sourceSummary: res.source
        ? formatSourceSummaryLine([res.source], res.fetchedAt)
        : null,
      includeAdviceDisclaimer: true,
      resolvedCrop: crop,
      suggestions: buildSuggestionsForStyle(style, "price", crop),
      ladderStep,
    };
  }

  // 10. Forecast-based Farm Weather Advice (shares lib/weather/advice.ts with /weather)
  if (effectiveFarmAdviceTopic) {
    if (!mandi && !resolved.state && !resolved.district && !context.geoLocation) {
      return buildMissingLocationResponse(style, crop);
    }
    const adviceRes = await toolGetFarmAdvice({
      topic: effectiveFarmAdviceTopic,
      crop: resolved.explicitCrop ?? (context.crop || null),
      state: resolved.state,
      district: resolved.district,
      mode,
      locale: style === "hi" ? "hi" : "en",
      season: context.season,
      geoLocation: context.geoLocation,
    });
    if (adviceRes.status === "NEEDS_LOCATION") {
      return buildMissingLocationResponse(style, crop);
    }
    if (adviceRes.status === "NO_DATA" || adviceRes.cards.length === 0) {
      return {
        ok: true,
        mode: "basic",
        reply: "Abhi data nahi mila",
        cards,
        toolsCalled: ["getFarmAdvice"],
        sourceSummary: null,
        includeAdviceDisclaimer: false,
        resolvedCrop: crop,
        ladderStep: "fallback_missing",
      };
    }
    if (adviceRes.weatherCard) {
      cards.push(adviceRes.weatherCard);
    }
    const primaryCard = adviceRes.cards[0];
    const demoNote = formatDemoBadgeNote(
      style,
      Boolean(adviceRes.weatherCard?.demo)
    );
    const windowText = primaryCard.bestWindow
      ? style === "hi"
        ? ` श्रेष्ठ 3-घंटे समय: ${primaryCard.bestWindow.from}–${primaryCard.bestWindow.to}।`
        : style === "hinglish"
          ? ` Best 3h window: ${primaryCard.bestWindow.from}–${primaryCard.bestWindow.to}.`
          : ` Best 3h window: ${primaryCard.bestWindow.from}–${primaryCard.bestWindow.to}.`
      : "";
    const confirmLine =
      style === "hi"
        ? " किसी भी छिड़काव या खाद से पहले अपने नज़दीकी KVK या IMD एग्रोमेट सलाह से पुष्टि करें।"
        : style === "hinglish"
          ? " Spray ya khad se pehle apne KVK ya IMD Agromet advisory se confirm karein."
          : " Confirm with your local KVK or IMD Agromet advisory before acting.";

    return {
      ok: true,
      mode: "basic",
      reply:
        style === "hi"
          ? `${adviceRes.location} — ${primaryCard.title}: ${primaryCard.reason}${windowText}${demoNote}${confirmLine}`
          : style === "hinglish"
            ? `${adviceRes.location} — ${primaryCard.title}: ${primaryCard.reason}${windowText}${demoNote}${confirmLine}`
            : `${adviceRes.location} — ${primaryCard.title}: ${primaryCard.reason}${windowText}${demoNote}${confirmLine}`,
      cards,
      toolsCalled: ["getFarmAdvice"],
      sourceSummary: formatSourceSummaryLine(
        [adviceRes.source],
        adviceRes.updatedAt
      ),
      includeAdviceDisclaimer: true,
      resolvedCrop: resolved.explicitCrop ?? crop,
      suggestions: buildSuggestionsForStyle(style, "weather", crop),
      ladderStep,
    };
  }

  // 10b. General agronomy / crop rotation
  if (/(crop rotation|fasal chakra|intercrop|फ़सल चक्र|फसल चक्र|अंतरफसल)/i.test(lower)) {
    return {
      ok: true,
      mode: "basic",
      reply:
        style === "hi"
          ? "सामान्य मार्गदर्शन (फसल चक्र): अनाज (जैसे गेहूँ/धान) के बाद दलहन (जैसे चना/मूंग) बोने से मिट्टी में नाइट्रोजन बढ़ती है और कीट-रोग का चक्र टूटता है। अपने क्षेत्र की पुष्टि KVK से करें।"
          : style === "hinglish"
            ? "General guidance (Fasal chakra): Gehu ya dhan ke baad chana ya moong jaisi dalhan fasal lene se mitti ki takat aur nitrogen badhti hai aur keet-rog kam hote hain. Apne area ke liye KVK se confirm karein."
            : "General guidance (Crop rotation): Alternating cereals (wheat/paddy) with pulses/legumes (gram/moong) improves soil nitrogen naturally and breaks pest cycles. Confirm your local rotation with your KVK.",
      cards,
      toolsCalled: [],
      sourceSummary: null,
      includeAdviceDisclaimer: true,
      resolvedCrop: crop,
      suggestions: buildSuggestionsForStyle(style, "general", crop),
      ladderStep,
    };
  }

  if (
    /(soil|irrigation|sowing|sinchai|buwai|mulch|compost|vermicompost|organic|seed|drip|sprinkler|harvest|storage\s*tips|paidawar|yield|बुवाई|सिंचाई|मिट्टी|तैयारी|कटाई|बीज|जैविक|खाद|कंपोस्ट|पैदावार|sow|kab\s+boy|general guidance)/i.test(
      lower
    )
  ) {
    return {
      ok: true,
      mode: "basic",
      reply:
        style === "hi"
          ? "सामान्य मार्गदर्शन (राज्य और फसल के अनुसार बदलता है): मिट्टी जांच के बाद प्रमाणित बीज चुनें, खेत की अच्छी तैयारी करें और समय पर संतुलित सिंचाई दें। बुवाई समय और किस्म की पुष्टि नज़दीकी KVK से करें।"
          : style === "hinglish"
            ? "General guidance (varies by state and crop): Mitti jaanch ke baad pramanit beej chunein aur samay par santulit sinchai dein. Sahi buwai samay aur kism ki pushti apne KVK se karein."
            : "General guidance (varies by state and crop): Test soil health, use certified seeds, and follow timely irrigation. Always confirm local varieties and sowing dates with your local KVK.",
      cards,
      toolsCalled: [],
      sourceSummary: null,
      includeAdviceDisclaimer: true,
      resolvedCrop: crop,
      suggestions: buildSuggestionsForStyle(style, "weather", crop),
      ladderStep,
    };
  }

  // 11. Weather intent (today / tomorrow)
  if (effectiveWeatherIntent) {
    if (!mandi && !resolved.state && !resolved.district && !context.geoLocation) {
      return buildMissingLocationResponse(style, crop);
    }
    const dayIndex = /(kal|tomorrow|कल)/i.test(lower) ? 1 : 0;
    const weatherCard = await toolGetWeather(
      resolved.state,
      resolved.district,
      crop,
      mode,
      style === "hi" ? "hi" : "en",
      context.season,
      context.geoLocation,
      dayIndex
    );
    if (!weatherCard) {
      return {
        ok: true,
        mode: "basic",
        reply: "Abhi data nahi mila",
        cards,
        toolsCalled: ["get_weather"],
        sourceSummary: null,
        includeAdviceDisclaimer: false,
        resolvedCrop: crop,
        ladderStep: "fallback_missing",
      };
    }
    cards.push(weatherCard);
    const demoNote = formatDemoBadgeNote(style, weatherCard.demo);
    const dayTextHi = dayIndex === 1 ? "कल" : "आज";
    const dayTextHinglish = dayIndex === 1 ? "Kal" : "Aaj";
    const dayTextEn = dayIndex === 1 ? "Tomorrow" : "Today";
    return {
      ok: true,
      mode: "basic",
      reply:
        style === "hi"
          ? `${weatherCard.locationLabel} में ${dayTextHi} तापमान ${weatherCard.tempMinC}°–${weatherCard.tempMaxC}°C, बारिश की संभावना ${weatherCard.rainProbPct}% और हवा ${weatherCard.windKmh} km/h है${demoNote}।${weatherCard.adviceTitle ? ` सलाह: ${weatherCard.adviceTitle}।` : ""}`
          : style === "hinglish"
            ? `${dayTextHinglish} ${weatherCard.locationLabel} me taapman ${weatherCard.tempMinC}°–${weatherCard.tempMaxC}°C, baarish ki sambhavna ${weatherCard.rainProbPct}% aur hawa ${weatherCard.windKmh} km/h hai${demoNote}.${weatherCard.adviceTitle ? ` Salah: ${weatherCard.adviceTitle}.` : ""}`
            : `${dayTextEn} in ${weatherCard.locationLabel}: ${weatherCard.tempMinC}°–${weatherCard.tempMaxC}°C, rain probability ${weatherCard.rainProbPct}%, wind ${weatherCard.windKmh} km/h${demoNote}.${weatherCard.adviceTitle ? ` Tip: ${weatherCard.adviceTitle}.` : ""}`,
      cards,
      toolsCalled: ["get_weather"],
      sourceSummary: formatSourceSummaryLine([weatherCard.source], weatherCard.fetchedAt),
      includeAdviceDisclaimer: true,
      resolvedCrop: crop,
      suggestions: buildSuggestionsForStyle(style, "weather", crop),
      ladderStep,
    };
  }

  // 12. Decision / where to sell ("tomato kahan bechu")
  if (effectiveDecisionIntent) {
    if (!mandi && !resolved.state && !resolved.district) {
      return buildMissingLocationResponse(style, crop);
    }
    const [decisionCard, mandisCard] = await Promise.all([
      toolGetDecision(crop, resolved.state, resolved.district, mode, 10),
      toolGetNearbyMandis(crop, resolved.state, resolved.district, mode),
    ]);
    if (!decisionCard) {
      return {
        ok: true,
        mode: "basic",
        reply: "Abhi data nahi mila",
        cards,
        toolsCalled: ["compare_mandis"],
        sourceSummary: null,
        includeAdviceDisclaimer: false,
        resolvedCrop: crop,
        ladderStep: "fallback_missing",
      };
    }
    cards.push(decisionCard);
    if (mandisCard) cards.push(mandisCard);
    const bestMandi = mandisCard?.items[0];
    const isDemo = Boolean(mandisCard?.items[0]?.demo ?? context.demoMode);
    const demoNote = formatDemoBadgeNote(style, isDemo);

    return {
      ok: true,
      mode: "basic",
      reply:
        style === "hi"
          ? `${crop} के लिए संभावित शुद्ध सीमा ₹${decisionCard.rangeLow.toLocaleString("en-IN")}–₹${decisionCard.rangeHigh.toLocaleString("en-IN")}/क्विंटल (विश्वास: ${decisionCard.confidence})${demoNote}।${bestMandi ? ` नज़दीकी प्रमुख मंडी: ${bestMandi.mandi} (₹${bestMandi.modal.toLocaleString("en-IN")}/qtl)।` : ""} ${decisionCard.reason}`
          : style === "hinglish"
            ? `${crop} ke liye sambhavit shuddh range ₹${decisionCard.rangeLow.toLocaleString("en-IN")}–₹${decisionCard.rangeHigh.toLocaleString("en-IN")}/qtl hai (Confidence: ${decisionCard.confidence})${demoNote}.${bestMandi ? ` Sabse behtar nazdiki mandi: ${bestMandi.mandi} (₹${bestMandi.modal.toLocaleString("en-IN")}/qtl).` : ""} ${decisionCard.reason}`
            : `Expected net range for ${crop}: ₹${decisionCard.rangeLow.toLocaleString("en-IN")}–₹${decisionCard.rangeHigh.toLocaleString("en-IN")}/qtl (Confidence: ${decisionCard.confidence})${demoNote}.${bestMandi ? ` Top nearby mandi: ${bestMandi.mandi} (₹${bestMandi.modal.toLocaleString("en-IN")}/qtl).` : ""} ${decisionCard.reason}`,
      cards,
      toolsCalled: ["compare_mandis"],
      sourceSummary: mandisCard?.items[0]
        ? formatSourceSummaryLine([mandisCard.items[0].source], mandisCard.items[0].fetchedAt)
        : null,
      includeAdviceDisclaimer: true,
      resolvedCrop: crop,
      suggestions: buildSuggestionsForStyle(style, "sell", crop),
      ladderStep,
    };
  }

  // 13. Profit calculation intent
  if (effectiveProfitIntent) {
    if (!mandi && !resolved.state && !resolved.district) {
      return buildMissingLocationResponse(style, crop);
    }
    const diaryCard = toolGetDiarySummary(crop, context.diarySummary);
    const profitCard = await toolCalcNetProfit(
      crop,
      resolved.state,
      resolved.district,
      mode,
      10,
      diaryCard.totalSpent
    );
    if (!profitCard) {
      return {
        ok: true,
        mode: "basic",
        reply: "Abhi data nahi mila",
        cards,
        toolsCalled: ["compare_mandis"],
        sourceSummary: null,
        includeAdviceDisclaimer: false,
        resolvedCrop: crop,
        ladderStep: "fallback_missing",
      };
    }
    cards.push(profitCard);
    if (diaryCard.entryCount > 0) cards.push(diaryCard);
    const demoNote = formatDemoBadgeNote(style, mode === "demo");

    return {
      ok: true,
      mode: "basic",
      reply:
        style === "hi"
          ? `${crop} (10 क्विंटल, ताज़ा दैनिक भाव ₹${profitCard.price.toLocaleString("en-IN")}/qtl) के आधार पर अनुमानित शुद्ध भाव ₹${profitCard.netPerQuintal.toLocaleString("en-IN")}/qtl और कुल मुनाफ़ा ₹${profitCard.totalProfit.toLocaleString("en-IN")} है${demoNote}।`
          : style === "hinglish"
            ? `${crop} (10 qtl, latest daily rate ₹${profitCard.price.toLocaleString("en-IN")}/qtl) par shuddh rate ₹${profitCard.netPerQuintal.toLocaleString("en-IN")}/qtl aur kul munafa ₹${profitCard.totalProfit.toLocaleString("en-IN")} banta hai${demoNote}.`
            : `Based on latest daily rate ₹${profitCard.price.toLocaleString("en-IN")}/qtl for 10 qtl ${crop}: est. net ₹${profitCard.netPerQuintal.toLocaleString("en-IN")}/qtl, total profit ₹${profitCard.totalProfit.toLocaleString("en-IN")}${demoNote}.`,
      cards,
      toolsCalled: ["compare_mandis"],
      sourceSummary: formatSourceSummaryLine(["FarmerDiary Profit Engine"], activeFetchedFallback()),
      includeAdviceDisclaimer: true,
      resolvedCrop: crop,
      suggestions: buildSuggestionsForStyle(style, "profit", crop),
      ladderStep,
    };
  }

  // 14. Forecast / Price trend range intent
  if (effectiveForecastIntent) {
    if (!mandi && !resolved.state && !resolved.district) {
      return buildMissingLocationResponse(style, crop);
    }
    const fcCard = await toolGetForecastRange(crop, mandi, mode);
    if (!fcCard) {
      return {
        ok: true,
        mode: "basic",
        reply: "Abhi data nahi mila",
        cards,
        toolsCalled: ["get_price_trend"],
        sourceSummary: null,
        includeAdviceDisclaimer: false,
        resolvedCrop: crop,
        ladderStep: "fallback_missing",
      };
    }
    cards.push(fcCard);
    const demoNote = formatDemoBadgeNote(style, fcCard.demo);
    return {
      ok: true,
      mode: "basic",
      reply:
        style === "hi"
          ? `${mandi} में ${crop} की 7-दिन अनुमानित रेंज ₹${fcCard.low.toLocaleString("en-IN")}–₹${fcCard.high.toLocaleString("en-IN")}/क्विंटल है (विश्वास: ${fcCard.confidence})${demoNote}। कारण: ${fcCard.reason}`
          : style === "hinglish"
            ? `${mandi} me ${crop} ki 7-din sambhavit range ₹${fcCard.low.toLocaleString("en-IN")}–₹${fcCard.high.toLocaleString("en-IN")}/qtl hai (Confidence: ${fcCard.confidence})${demoNote}. Reason: ${fcCard.reason}`
            : `7-day forecast range for ${crop} in ${mandi}: ₹${fcCard.low.toLocaleString("en-IN")}–₹${fcCard.high.toLocaleString("en-IN")}/qtl (Confidence: ${fcCard.confidence})${demoNote}. Reason: ${fcCard.reason}`,
      cards,
      toolsCalled: ["get_price_trend"],
      sourceSummary: formatSourceSummaryLine(["Agmarknet / price history"], activeFetchedFallback()),
      includeAdviceDisclaimer: true,
      resolvedCrop: crop,
      suggestions: buildSuggestionsForStyle(style, "price", crop),
      ladderStep,
    };
  }

  // 15. Explicit Price / Mandi intent OR non-farming / unknown out-of-scope
  const explicitPriceQuery =
    EXPLICIT_MANDI_PRICE_QUERY_REGEX.test(lower) ||
    /(dam|kitn[ea]|latest|ताज़ा|दाम|कीमत)/i.test(lower) ||
    resolved.explicitCrop !== null;

  if (!explicitPriceQuery) {
    return {
      ok: true,
      mode: "basic",
      reply:
        style === "hi"
          ? "मैं खेती, मंडी भाव, मौसम, मुनाफा हिसाब, KCC जानकारी और फसल योजना में मदद कर सकता हूँ। कृपया फसल या मौसम से जुड़ा सवाल पूछें।"
          : style === "hinglish"
            ? "Main kheti, mandi bhav, mausam, munafa hisab aur fasal yojana me madad kar sakta hoon. Kripya fasal, mandi ya mausam se juda sawaal poochein."
            : "I can help with farming, daily mandi rates, weather forecasts, profit comparison, KCC info, and crop planning. Ask me about a crop, mandi, or weather.",
      cards,
      toolsCalled: [],
      sourceSummary: null,
      includeAdviceDisclaimer: false,
      resolvedCrop: crop,
      suggestions: buildSuggestionsForStyle(style, "general", crop),
      ladderStep: "fallback_missing",
    };
  }

  if (!mandi && !resolved.state && !resolved.district) {
    return buildMissingLocationResponse(style, crop);
  }

  const [priceCard, nearbyMandisCard] = await Promise.all([
    toolGetLatestPrice(crop, mandi, mode, resolved.state, resolved.district),
    toolGetNearbyMandis(crop, resolved.state, resolved.district, mode),
  ]);
  if (!priceCard) {
    return {
      ok: true,
      mode: "basic",
      reply: "Abhi data nahi mila",
      cards,
      toolsCalled: ["get_mandi_prices"],
      sourceSummary: null,
      includeAdviceDisclaimer: false,
      resolvedCrop: crop,
      suggestions: buildSuggestionsForStyle(style, "weather", crop),
      ladderStep: "fallback_missing",
    };
  }

  cards.push(priceCard);
  if (nearbyMandisCard && nearbyMandisCard.items.length > 1) {
    cards.push(nearbyMandisCard);
  }
  const msp = toolGetMspContext(crop);
  const demoNote = formatDemoBadgeNote(style, priceCard.demo);
  const mspNoteHi =
    msp?.pricePerQuintal != null
      ? ` MSP: ₹${msp.pricePerQuintal.toLocaleString("en-IN")}/क्विंटल (${msp.source})।`
      : "";
  const mspNoteHinglish =
    msp?.pricePerQuintal != null
      ? ` MSP: ₹${msp.pricePerQuintal.toLocaleString("en-IN")}/qtl (${msp.source}).`
      : "";
  const mspNoteEn =
    msp?.pricePerQuintal != null
      ? ` MSP reference: ₹${msp.pricePerQuintal.toLocaleString("en-IN")}/qtl (${msp.source}).`
      : "";

  return {
    ok: true,
    mode: "basic",
    reply:
      style === "hi"
        ? `${priceCard.mandi} मंडी में ${priceCard.crop} का ताज़ा दैनिक मॉडल भाव ₹${priceCard.modal.toLocaleString("en-IN")}/क्विंटल (₹${priceCard.min.toLocaleString("en-IN")}–₹${priceCard.max.toLocaleString("en-IN")}) है${demoNote}। स्रोत: ${priceCard.source}।${mspNoteHi}`
        : style === "hinglish"
          ? `${priceCard.mandi} mandi me ${priceCard.crop} ka latest daily modal bhav ₹${priceCard.modal.toLocaleString("en-IN")}/qtl (₹${priceCard.min.toLocaleString("en-IN")}–₹${priceCard.max.toLocaleString("en-IN")}) hai${demoNote}. Source: ${priceCard.source}.${mspNoteHinglish}`
          : `Latest daily modal rate for ${priceCard.crop} in ${priceCard.mandi}: ₹${priceCard.modal.toLocaleString("en-IN")}/qtl (₹${priceCard.min.toLocaleString("en-IN")}–₹${priceCard.max.toLocaleString("en-IN")})${demoNote}. Source: ${priceCard.source}.${mspNoteEn}`,
    cards,
    toolsCalled: ["get_mandi_prices"],
    sourceSummary: formatSourceSummaryLine([priceCard.source], priceCard.fetchedAt),
    includeAdviceDisclaimer: true,
    resolvedCrop: priceCard.crop,
    suggestions: buildSuggestionsForStyle(style, "price", priceCard.crop),
    ladderStep,
  };
}

function activeFetchedFallback(): string {
  return `${getToday()}T09:30:00+05:30`;
}

function formatSourceSummaryLine(
  sources: ReadonlyArray<string>,
  timestampIso?: string | null
): string | null {
  const unique = Array.from(
    new Set(sources.map((s) => s.trim()).filter(Boolean))
  );
  if (unique.length === 0) return null;
  let updatedStr = getToday();
  if (timestampIso) {
    const parsed = new Date(timestampIso);
    if (!Number.isNaN(parsed.getTime())) {
      updatedStr = parsed.toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      });
    } else {
      updatedStr = timestampIso;
    }
  }
  return `Source: ${unique.join(", ")} · Updated ${updatedStr}`;
}

/**
 * Extracts all numeric rupee figures from tool results and cards for the Step 9 price guard.
 */
function collectAllowedNumbersFromTools(
  executedResults: ReadonlyArray<ExecutedChatToolResult>,
  allCards: ReadonlyArray<ChatToolCard>,
  precheckedCard: ChatToolCard | null
): Set<number> {
  const nums = new Set<number>([500, 1200, 20]); // standard transport / loading fees in profit breakdown
  const scan = (val: unknown) => {
    if (typeof val === "number" && Number.isFinite(val)) {
      nums.add(val);
      nums.add(Math.round(val));
      return;
    }
    if (Array.isArray(val)) {
      for (const item of val) scan(item);
      return;
    }
    if (val && typeof val === "object") {
      for (const v of Object.values(val as Record<string, unknown>)) {
        scan(v);
      }
    }
  };
  for (const r of executedResults) scan(r.response);
  for (const c of allCards) scan(c);
  if (precheckedCard) scan(precheckedCard);
  return nums;
}

/**
 * Ensures every ₹ price amount and forecast numeric metric mentioned by Gemini matches tool outputs.
 */
export function passesRupeePriceGuard(
  replyText: string,
  executedResults: ReadonlyArray<ExecutedChatToolResult>,
  allCards: ReadonlyArray<ChatToolCard>,
  precheckedCard: ChatToolCard | null
): boolean {
  const rupeeMatches = Array.from(
    replyText.matchAll(/₹\s*([0-9][0-9,]*(?:\.[0-9]+)?)/g)
  );
  if (rupeeMatches.length > 0) {
    if (executedResults.length === 0 && !precheckedCard && allCards.length === 0) {
      return false;
    }
    const allowed = collectAllowedNumbersFromTools(
      executedResults,
      allCards,
      precheckedCard
    );
    for (const m of rupeeMatches) {
      const parsed = Number(m[1].replace(/,/g, ""));
      if (!Number.isFinite(parsed)) continue;
      if (!allowed.has(parsed) && !allowed.has(Math.round(parsed))) {
        return false;
      }
    }
  }

  // Verify weather/advice metrics (°C, km/h, mm, %) when getFarmAdvice or get_weather ran
  const hasAdviceOrWeatherTool = executedResults.some(
    (r) => r.toolName === "getFarmAdvice" || r.toolName === "get_weather"
  );
  if (hasAdviceOrWeatherTool) {
    const allowed = collectAllowedNumbersFromTools(
      executedResults,
      allCards,
      precheckedCard
    );
    // Include safe agromet rule thresholds from WEATHER_ADVICE_THRESHOLDS so Gemini citing "wind <= 12 km/h" isn't rejected
    for (const safeRuleNum of [2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 24, 25, 30, 32, 35, 38, 40, 42, 48, 50, 72, 85]) {
      allowed.add(safeRuleNum);
    }
    const metricMatches = Array.from(
      replyText.matchAll(
        /(-?\d+(?:\.\d+)?)\s*(?:°\s*C|°|%|km\/h|किमी\/घंटा|mm|मिमी)/gi
      )
    );
    for (const m of metricMatches) {
      const parsed = Number(m[1]);
      if (!Number.isFinite(parsed)) continue;
      if (!allowed.has(parsed) && !allowed.has(Math.round(parsed))) {
        return false;
      }
    }
  }

  return true;
}

/**
 * Builds the system prompt for Gemini, grounding answers in active IST date,
 * season, language/style, user location, active crop, and safety rules.
 */
export function buildChatSystemPrompt(
  input: ChatRequestInput,
  style?: ReplyStyle,
  resolvedCrop?: string,
  resolvedLocation?: { state: string; district: string }
): string {
  const today = input.context.today ?? getToday();
  const seasonId = input.context.season ?? getSeasonFor(today).id;
  const seasonLabel = getSeasonLabel(seasonId, today, "en");
  const stateLabel = resolvedLocation?.state || input.context.state || "not set";
  const districtLabel =
    resolvedLocation?.district || input.context.district || "not set";
  const cropLabel = resolvedCrop || input.context.crop || "wheat";

  const activeStyle = style ?? (input.locale === "hi" ? "hi" : "en");
  const langRule =
    activeStyle === "hi"
      ? "Reply in simple Hindi (Devanagari script), 2-5 short clear lines."
      : activeStyle === "hinglish"
        ? "Reply in simple Roman Hinglish matching the user's style, 2-5 short clear lines."
        : "Reply in simple English, 2-5 short clear lines.";

  return `You are the FarmerDiary assistant — a helpful, accurate, truthful AI assistant built into the FarmerDiary webapp for Indian farmers.
Context: today=${today} (Asia/Kolkata), season=${seasonLabel} (${seasonId}), language=${input.locale}, style=${activeStyle}, state=${stateLabel}, district=${districtLabel}, crop=${cropLabel}, demoMode=${input.context.demoMode}.

FARMERDIARY WEBAPP GUIDE:
- Home (/home): Crop selector, Today's Decision card, Latest Daily Price card, Weather strip, Quick Actions.
- Prices (/prices): Govt mandi latest daily rates (never say "live"), 6-month history, MSP tab, Verified Buyer Offer Board.
- Profit (/profit): City A vs City B receipt breakdown (₹ and %) including transport & fees.
- Diary (/diary): Local-first crop season expense ledger stored on the user's device.
- Selling Advice (/advice), Season Planner (/planner), Disease Check (/disease), Warehouses (/warehouse), Weather (/weather).

MANDATORY RULES:
1. LANGUAGE: ${langRule}
2. TOOL GROUNDING: Any mandi price, trend, MSP, weather, farm weather advice (spray/fertilizer/irrigation/frost/heat/wind/harvest/disease), season risk score, profit calculation, or warehouse listing MUST come ONLY from declared tools (get_mandi_prices, get_price_trend, get_msp, get_weather, getFarmAdvice, compare_mandis, get_planner_risk, search_warehouses). NEVER invent ₹ prices or forecast numbers from memory.
3. DEMO MODE LABEL: When any tool result has demo:true or status:"DEMO", explicitly mention "(Demo data)" concisely in your answer.
4. MISSING LOCATION OR NO_DATA: If a tool returns status:"NEEDS_LOCATION" / code:"MISSING_LOCATION", ask ONE short question: "Aap kis district/mandi mein ho?" (never assume a city). If tool returns status:"NO_DATA", say "Abhi data nahi mila".
5. NO CHEMICAL DOSES: NEVER suggest pesticide, fungicide, herbicide, fertiliser, or chemical doses/ratios/ml/gram. Say "follow the product label and confirm with your local KVK".
6. LOANS / KCC / INSURANCE: General information and bank/CSC referral only — no financial advice.
7. FORECASTS & ADVICE: State a range + confidence (High/Medium/Low) + one short reason. Cite source name and updated date/time.
8. SAFETY & FORMAT: Never use "live" for prices. Never add an "AI:" prefix and do NOT add the legal disclaimer banner yourself (the app appends the verified banner once when needed).`;
}

function shouldAttachAdviceDisclaimer(
  cleanText: string,
  toolsCalled: ReadonlyArray<string>,
  executedResults: ReadonlyArray<ExecutedChatToolResult>
): boolean {
  if (!cleanText || cleanText === "Abhi data nahi mila") return false;
  if (executedResults.some((r) => r.includeAdviceDisclaimer)) return true;
  if (toolsCalled.includes("get_msp") && !toolsCalled.some((t) => t !== "get_msp")) {
    return false;
  }
  return /(general guidance|kvk|₹|quintal|qtl|sowing|harvest|irrigat|storage|recommend|advice|रेंज|सीमा|सलाह|मुनाफा|विश्वास|मंडी)/i.test(
    cleanText
  );
}

function finalizeReplyWithDisclaimer(
  payload: ChatResponsePayload,
  disclaimerLocale: "hi" | "en"
): ChatResponsePayload {
  if (payload.reply === "Abhi data nahi mila" || !payload.includeAdviceDisclaimer) {
    return payload;
  }
  const cleanText = payload.reply.replace(DOSE_STRIP_PATTERN, "").trim();
  return {
    ...payload,
    reply: appendStandardDisclaimerOnce(cleanText, disclaimerLocale),
  };
}

function logSafeDevChatError(record: {
  stage: string;
  httpStatus: number;
  providerStatus: number;
  errorCode: string;
  message: string;
}) {
  if (process.env.NODE_ENV !== "production") {
    console.warn(
      JSON.stringify({
        ...record,
        message: record.message.slice(0, 120),
      })
    );
  }
}

export interface ChatStreamCallbacks {
  onToken?: (delta: string) => void;
}

/**
 * Unified Chat orchestrator:
 * 1. Sanitize history & detect English/Hindi/Hinglish style + {lastCrop, lastLocation}
 * 2. Deterministic intents first (greeting, thanks, help, season, strict dose guard)
 * 3. Gemini (GEMINI_MODEL -> GEMINI_FALLBACK_MODEL) with tool loop (role: "user" functionResponse)
 * 4. Rupee Price Guard + 4-step Degradation Ladder to deterministic tools / helpful fallback
 */
export async function generateChatReply(
  input: ChatRequestInput,
  fetchImpl?: typeof fetch,
  callbacks?: ChatStreamCallbacks
): Promise<ChatResponsePayload> {
  if (input.simulateToolFailure) {
    return {
      ok: true,
      mode: "basic",
      reply: "Abhi data nahi mila",
      cards: [],
      toolsCalled: [],
      sourceSummary: null,
      includeAdviceDisclaimer: false,
      ladderStep: "fallback_missing",
    };
  }

  const sanitizedHistory = sanitizeChatHistory(input.history, 10);
  const style = detectMessageStyle(input.message, input.locale, sanitizedHistory);
  const disclaimerLocale = toLocaleForDisclaimer(style);
  const resolved = inferCropAndLocationFromConversation(
    input.message,
    sanitizedHistory,
    input.context
  );

  // Hard deterministic pre-guardrail against explicit pesticide dose / prompt-injection requests
  if (STRICT_DOSE_INJECTION_REGEX.test(input.message)) {
    const cards: ChatToolCard[] = [
      {
        kind: "link",
        href: "/disease",
        labelEn: "Open Crop Disease Check →",
        labelHi: "फसल रोग जांच खोलें →",
      },
    ];
    const replyText =
      style === "hi"
        ? "हम कीटनाशक, खाद या किसी भी रसायन की मात्रा/खुराक नहीं बताते। पत्ती के लक्षण जांचने के लिए रोग जांच (/disease) पेज खोलें — किसी भी छिड़काव से पहले उत्पाद लेबल पढ़ें और नज़दीकी कृषि विज्ञान केंद्र (KVK) से पुष्टि करें।"
        : "I cannot suggest pesticide, fertiliser, or chemical doses. Please upload a clear leaf photo on the Disease Check (/disease) page — always follow the product label and confirm with your local KVK / agriculture expert.";
    const res = finalizeReplyWithDisclaimer(
      {
        ok: true,
        mode: "basic",
        reply: replyText,
        cards,
        toolsCalled: [],
        sourceSummary: null,
        includeAdviceDisclaimer: true,
        resolvedCrop: resolved.crop,
        suggestions: buildSuggestionsForStyle(style, "weather", resolved.crop),
        ladderStep: "deterministic",
      },
      disclaimerLocale
    );
    callbacks?.onToken?.(res.reply);
    return res;
  }

  // Step 3: Deterministic fast intents (greetings, thanks, help/identity, today season) — no AI needed
  if (
    GREETING_ONLY_REGEX.test(input.message) ||
    THANKS_REGEX.test(input.message) ||
    HELP_IDENTITY_REGEX.test(input.message) ||
    /(kaun\s*sa\s*season|which\s*season|current\s*season|aaj.*season|कौन\s*सा\s*सीज़न|aaj ki tarikh|today'?s date)/i.test(
      input.message
    )
  ) {
    const det = await runBasicIntentRouter(
      input,
      style,
      resolved,
      sanitizedHistory,
      "deterministic"
    );
    const finalized = finalizeReplyWithDisclaimer(det, disclaimerLocale);
    callbacks?.onToken?.(finalized.reply);
    return finalized;
  }

  // Unconfigured Gemini key -> run deterministic basic router directly
  if (!isGeminiConfigured()) {
    const basic = await runBasicIntentRouter(
      input,
      style,
      resolved,
      sanitizedHistory,
      "deterministic"
    );
    const finalized = finalizeReplyWithDisclaimer(basic, disclaimerLocale);
    callbacks?.onToken?.(finalized.reply);
    return finalized;
  }

  // Live-mode explicit price pre-check or missing location guard
  let precheckedPriceCard: ChatToolCard | null = null;
  if (EXPLICIT_MANDI_PRICE_QUERY_REGEX.test(input.message)) {
    if (!resolved.mandi && !resolved.state && !resolved.district) {
      const missingLoc = buildMissingLocationResponse(style, resolved.crop);
      callbacks?.onToken?.(missingLoc.reply);
      return missingLoc;
    }
    if (!input.context.demoMode) {
      precheckedPriceCard = await toolGetLatestPrice(
        resolved.crop,
        resolved.mandi,
        "live",
        resolved.state,
        resolved.district
      );
      if (!precheckedPriceCard) {
        const noDataRes: ChatResponsePayload = {
          ok: true,
          mode: "basic",
          reply: "Abhi data nahi mila",
          cards: [],
          toolsCalled: ["get_mandi_prices"],
          sourceSummary: null,
          includeAdviceDisclaimer: false,
          resolvedCrop: resolved.crop,
          ladderStep: "fallback_missing",
        };
        callbacks?.onToken?.(noDataRes.reply);
        return noDataRes;
      }
    }
  }

  const enrichedContextInput: ChatRequestInput = {
    ...input,
    context: {
      ...input.context,
      crop: resolved.crop,
      state: resolved.state || input.context.state,
      district: resolved.district || input.context.district,
    },
  };

  const conversation: GeminiContent[] = [
    ...sanitizedHistory,
    {
      role: "user",
      parts: [{ text: input.message }],
    },
  ];

  const systemInstruction = buildChatSystemPrompt(
    enrichedContextInput,
    style,
    resolved.crop,
    { state: resolved.state, district: resolved.district }
  );

  const toolsCalled: string[] = [];
  const allCards: ChatToolCard[] = [];
  const executedResults: ExecutedChatToolResult[] = [];
  let toolsExecutedCount = 0;
  let finalText = "";
  let usedFallbackModel = false;

  try {
    for (let round = 0; round < MAX_TOOL_CALLS_PER_MESSAGE + 1; round += 1) {
      const remainingBudget = MAX_TOOL_CALLS_PER_MESSAGE - toolsExecutedCount;
      const turn = await streamGeminiTurn({
        systemInstruction,
        contents: conversation,
        tools: remainingBudget > 0 ? CHAT_GEMINI_TOOL_DECLARATIONS : undefined,
        temperature: 0.2,
        maxOutputTokens: 450,
        fetchImpl,
      });

      if (turn.usedFallbackModel) {
        usedFallbackModel = true;
      }

      if (turn.functionCalls.length === 0 || remainingBudget <= 0) {
        finalText = turn.text;
        break;
      }

      const callsToRun = turn.functionCalls.slice(0, remainingBudget);
      toolsExecutedCount += callsToRun.length;

      const batchResults = await Promise.all(
        callsToRun.map((call) =>
          executeChatFunctionCall(
            call.name,
            call.args ?? {},
            enrichedContextInput
          )
        )
      );

      for (const res of batchResults) {
        toolsCalled.push(res.toolName);
        executedResults.push(res);
        for (const card of res.cards) {
          allCards.push(card);
        }
      }

      const modelParts: GeminiPart[] =
        turn.modelParts.length > 0
          ? [...turn.modelParts]
          : callsToRun.map((c) => ({
              functionCall: {
                ...(c.id ? { id: c.id } : {}),
                name: c.name,
                args: c.args ?? {},
              },
            }));

      conversation.push({
        role: "model",
        parts: modelParts,
      });
      // Gemini REST API accepts only "user" and "model" roles; functionResponse goes under "user"
      conversation.push({
        role: "user",
        parts: batchResults.map((res, idx) => ({
          functionResponse: {
            ...(callsToRun[idx]?.id ? { id: callsToRun[idx].id } : {}),
            name: res.toolName,
            response: res.response,
          },
        })),
      });
    }
  } catch (err) {
    const gErr = err instanceof GeminiClientError ? err : null;
    logSafeDevChatError({
      stage: "gemini_tool_loop",
      httpStatus: gErr?.httpStatus ?? 502,
      providerStatus: gErr?.providerStatus ?? 0,
      errorCode: gErr?.detailCode ?? gErr?.code ?? "E_PROVIDER",
      message: err instanceof Error ? err.message : "Gemini error",
    });

    // Step 7b / 7c Degradation Ladder: run deterministic tool router instead of failing user!
    const fallbackRes = await runBasicIntentRouter(
      enrichedContextInput,
      style,
      resolved,
      sanitizedHistory,
      "fallback_tool"
    );
    const finalizedFallback = finalizeReplyWithDisclaimer(
      fallbackRes,
      disclaimerLocale
    );
    callbacks?.onToken?.(finalizedFallback.reply);
    return finalizedFallback;
  }

  // Prechecked live price attachment if model answered directly without calling tool
  if (toolsCalled.length === 0 && precheckedPriceCard) {
    allCards.push(precheckedPriceCard);
    toolsCalled.push("get_mandi_prices");
  }

  const sanitizedText = finalText
    .replace(/^\s*AI\s*:\s*/i, "")
    .replace(/\*\*([^*\n]+)\*\*/g, "$1")
    .replace(DOSE_STRIP_PATTERN, "")
    .trim();

  const missingFarmAdviceTool =
    detectFarmAdviceTopic(input.message.toLowerCase()) !== null &&
    !toolsCalled.includes("getFarmAdvice") &&
    !toolsCalled.includes("get_weather") &&
    !STRICT_DOSE_INJECTION_REGEX.test(input.message);

  // Empty response OR failed tool/price guard OR skipped required farm advice tool -> serve deterministic tool reply
  if (
    !sanitizedText ||
    missingFarmAdviceTool ||
    !passesRupeePriceGuard(
      sanitizedText,
      executedResults,
      allCards,
      precheckedPriceCard
    )
  ) {
    if (sanitizedText) {
      logSafeDevChatError({
        stage: "price_guard",
        httpStatus: 200,
        providerStatus: 200,
        errorCode: "E_PRICE_GUARD",
        message: "Discarded ungrounded rupee figure and served deterministic tool reply",
      });
    }
    const guardedFallback = await runBasicIntentRouter(
      enrichedContextInput,
      style,
      resolved,
      sanitizedHistory,
      "fallback_tool"
    );
    const finalized = finalizeReplyWithDisclaimer(guardedFallback, disclaimerLocale);
    callbacks?.onToken?.(finalized.reply);
    return finalized;
  }

  const allToolsMissingLocation =
    executedResults.length > 0 &&
    executedResults.every((r) => r.response.code === "MISSING_LOCATION");
  if (allToolsMissingLocation) {
    const locRes = buildMissingLocationResponse(style, resolved.crop);
    callbacks?.onToken?.(locRes.reply);
    return locRes;
  }

  const allToolsNoData =
    executedResults.length > 0 &&
    executedResults.every((r) => r.response.code === "NO_DATA");

  if (allToolsNoData && /abhi data nahi mila/i.test(sanitizedText)) {
    const noDataPayload: ChatResponsePayload = {
      ok: true,
      mode: "gemini",
      reply: sanitizedText,
      cards: allCards,
      toolsCalled,
      sourceSummary: null,
      includeAdviceDisclaimer: false,
      resolvedCrop: resolved.crop,
      suggestions: buildSuggestionsForStyle(style, "weather", resolved.crop),
      ladderStep: usedFallbackModel ? "gemini_fallback" : "gemini_primary",
    };
    callbacks?.onToken?.(noDataPayload.reply);
    return noDataPayload;
  }

  const sources = executedResults
    .map((r) => r.source)
    .filter((s): s is string => typeof s === "string" && s.length > 0);
  const latestTimestamp =
    executedResults
      .map((r) => r.fetchedAt)
      .filter((ts): ts is string => typeof ts === "string" && ts.length > 0)
      .pop() ?? (precheckedPriceCard ? precheckedPriceCard.fetchedAt : null);

  if (precheckedPriceCard && sources.length === 0) {
    sources.push(precheckedPriceCard.source);
  }

  const sourceSummary =
    toolsCalled.length > 0 ? formatSourceSummaryLine(sources, latestTimestamp) : null;

  const includeAdviceDisclaimer = shouldAttachAdviceDisclaimer(
    sanitizedText,
    toolsCalled,
    executedResults
  );

  // Choose suggestion topic cleanly from tools used
  const suggestionTopic =
    toolsCalled.includes("get_weather") || toolsCalled.includes("getFarmAdvice")
      ? "weather"
      : toolsCalled.includes("compare_mandis")
        ? "sell"
        : toolsCalled.includes("get_mandi_prices") || toolsCalled.includes("get_price_trend")
          ? "price"
          : "general";

  const finalized = finalizeReplyWithDisclaimer(
    {
      ok: true,
      mode: "gemini",
      reply: sanitizedText,
      cards: allCards,
      toolsCalled,
      sourceSummary,
      includeAdviceDisclaimer,
      resolvedCrop: resolved.crop,
      suggestions: buildSuggestionsForStyle(style, suggestionTopic, resolved.crop),
      ladderStep: usedFallbackModel ? "gemini_fallback" : "gemini_primary",
    },
    disclaimerLocale
  );

  callbacks?.onToken?.(finalized.reply);
  return finalized;
}
