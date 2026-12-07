import enDict from "@/i18n/en.json";
import hiDict from "@/i18n/hi.json";
import type { Locale } from "@/i18n/types";

export type GeminiErrorCode = "AI_BUSY" | "AI_ERROR";

export interface GeminiSafetySetting {
  category:
    | "HARM_CATEGORY_HARASSMENT"
    | "HARM_CATEGORY_HATE_SPEECH"
    | "HARM_CATEGORY_SEXUALLY_EXPLICIT"
    | "HARM_CATEGORY_DANGEROUS_CONTENT";
  threshold: "BLOCK_MEDIUM_AND_ABOVE";
}

export const DEFAULT_GEMINI_SAFETY_SETTINGS: ReadonlyArray<GeminiSafetySetting> = [
  { category: "HARM_CATEGORY_HARASSMENT", threshold: "BLOCK_MEDIUM_AND_ABOVE" },
  { category: "HARM_CATEGORY_HATE_SPEECH", threshold: "BLOCK_MEDIUM_AND_ABOVE" },
  {
    category: "HARM_CATEGORY_SEXUALLY_EXPLICIT",
    threshold: "BLOCK_MEDIUM_AND_ABOVE",
  },
  {
    category: "HARM_CATEGORY_DANGEROUS_CONTENT",
    threshold: "BLOCK_MEDIUM_AND_ABOVE",
  },
];

export interface GeminiFunctionDeclaration {
  name: string;
  description: string;
  parameters?: Record<string, unknown>;
}

export interface GeminiFunctionCall {
  id?: string;
  name: string;
  args?: Record<string, unknown>;
}

export type GeminiPart =
  | { text: string; thoughtSignature?: string }
  | { inlineData: { mimeType: string; data: string } }
  | { functionCall: GeminiFunctionCall; thoughtSignature?: string }
  | {
      functionResponse: {
        id?: string;
        name: string;
        response: Record<string, unknown>;
      };
    };

export interface GeminiContent {
  role: "user" | "model" | "function";
  parts: ReadonlyArray<GeminiPart>;
}

export interface GeminiCallOptions {
  systemInstruction: string;
  contents: ReadonlyArray<GeminiContent>;
  tools?: ReadonlyArray<GeminiFunctionDeclaration>;
  temperature?: number;
  maxOutputTokens?: number;
  responseMimeType?: "text/plain" | "application/json";
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

export interface GeminiTurnResult {
  text: string;
  functionCalls: ReadonlyArray<GeminiFunctionCall>;
  modelParts: ReadonlyArray<GeminiPart>;
}

const GEMINI_TIMEOUT_MS = 20_000;

export class GeminiClientError extends Error {
  readonly code: GeminiErrorCode;
  readonly httpStatus: number;
  readonly providerStatus?: number;
  readonly detailCode?: string;

  constructor(
    code: GeminiErrorCode,
    message: string = code,
    httpStatus = code === "AI_BUSY" ? 503 : 502,
    providerStatus?: number,
    detailCode?: string
  ) {
    super(message);
    this.name = "GeminiClientError";
    this.code = code;
    this.httpStatus = httpStatus;
    this.providerStatus = providerStatus;
    this.detailCode = detailCode;
  }
}

export function assertServerGeminiContext(): void {
  if (typeof window !== "undefined") {
    throw new Error("lib/ai/gemini.ts must only be executed on the server.");
  }
}

export function isGeminiConfigured(): boolean {
  assertServerGeminiContext();
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

export function getGeminiServerConfig(): {
  apiKey: string;
  model: string;
  fallbackModel: string | null;
} {
  assertServerGeminiContext();
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const model = process.env.GEMINI_MODEL?.trim();
  const rawFallback =
    process.env.GEMINI_FALLBACK_MODEL?.trim() || "gemini-2.5-flash-lite";
  const fallbackModel =
    rawFallback && rawFallback !== model ? rawFallback : null;

  if (!apiKey) {
    throw new GeminiClientError(
      "AI_ERROR",
      "Missing required server configuration: GEMINI_API_KEY",
      500
    );
  }
  if (!model) {
    throw new GeminiClientError(
      "AI_ERROR",
      "Missing required server configuration: GEMINI_MODEL",
      500
    );
  }
  return { apiKey, model, fallbackModel };
}

export function getStandardDisclaimer(locale: Locale): string {
  return locale === "hi"
    ? hiDict.foundation.aiBannerHi
    : enDict.foundation.aiBanner;
}

/**
 * Strips any accidental "AI:" prefix and appends the standard disclaimer ONCE
 * in the active locale without duplicating it.
 */
export function appendStandardDisclaimerOnce(
  text: string,
  locale: Locale
): string {
  const cleaned = text.replace(/^\s*AI\s*:\s*/i, "").trim();
  const enBanner = enDict.foundation.aiBanner;
  const hiBanner = hiDict.foundation.aiBannerHi;

  if (cleaned.includes(enBanner) || cleaned.includes(hiBanner)) {
    return cleaned;
  }

  const disclaimer = getStandardDisclaimer(locale);
  if (!cleaned) {
    return disclaimer;
  }
  return `${cleaned}\n\n${disclaimer}`;
}

export function buildGroundedSystemInstruction(params: {
  locale: Locale;
  roleInstruction: string;
}): string {
  const langInstruction =
    params.locale === "hi"
      ? "Reply in simple Hindi (Devanagari script), using short clear sentences."
      : "Reply in simple English, using short clear sentences.";

  return `${params.roleInstruction}

MANDATORY GROUNDING & SAFETY RULES:
1. Prices, MSP, weather, and mandi data must come ONLY from the app's own verified tool/data rows supplied in context (/api/prices, MSP table, /api/weather). NEVER state a price or market rate from memory. If no data is provided or tool returns NO_DATA, say "Abhi data nahi mila".
2. Every forecast or selling/planning advice must include: a price/value range, a confidence level (High/Medium/Low), and a short reason.
3. NEVER suggest pesticide, fungicide, herbicide, fertiliser, or chemical doses, ratios, or spray volumes. Always say "confirm with your local KVK".
4. Loan, KCC, and crop insurance answers must provide general information and bank/CSC referral only — no financial advice.
5. ${langInstruction}
6. Do NOT add a prefix like "AI:" to your response and do NOT append a disclaimer banner yourself (the app appends the verified banner once).`;
}

async function isQuotaExceededResponse(res: Response): Promise<boolean> {
  if (res.status === 429) return true;
  try {
    const bodyText = await res.text();
    return /RESOURCE_EXHAUSTED|quota|rate.?limit/i.test(bodyText);
  } catch {
    return false;
  }
}

function extractPartsFromCandidatePayload(payload: unknown): {
  text: string;
  functionCalls: GeminiFunctionCall[];
  modelParts: GeminiPart[];
} {
  if (typeof payload !== "object" || payload === null || !("candidates" in payload)) {
    return { text: "", functionCalls: [], modelParts: [] };
  }
  const candidates = (payload as { candidates?: unknown }).candidates;
  if (!Array.isArray(candidates) || candidates.length === 0) {
    return { text: "", functionCalls: [], modelParts: [] };
  }
  const first = candidates[0] as {
    content?: { parts?: ReadonlyArray<GeminiPart> };
  };
  const parts = first?.content?.parts;
  if (!Array.isArray(parts)) {
    return { text: "", functionCalls: [], modelParts: [] };
  }

  let text = "";
  const functionCalls: GeminiFunctionCall[] = [];
  const cleanModelParts: GeminiPart[] = [];
  for (const part of parts) {
    if (!part) continue;
    if ("text" in part && typeof part.text === "string") {
      text += part.text;
      if (part.text.length > 0) {
        cleanModelParts.push(part);
      }
    } else if (
      "functionCall" in part &&
      part.functionCall &&
      typeof part.functionCall.name === "string"
    ) {
      cleanModelParts.push(part);
      functionCalls.push({
        id: part.functionCall.id,
        name: part.functionCall.name,
        args:
          typeof part.functionCall.args === "object" &&
          part.functionCall.args !== null
            ? (part.functionCall.args as Record<string, unknown>)
            : {},
      });
    }
  }
  return { text, functionCalls, modelParts: cleanModelParts };
}

function buildGeminiRequestBody(options: GeminiCallOptions): string {
  const payload: Record<string, unknown> = {
    systemInstruction: {
      parts: [{ text: options.systemInstruction }],
    },
    contents: options.contents,
    safetySettings: DEFAULT_GEMINI_SAFETY_SETTINGS,
    generationConfig: {
      temperature: options.temperature ?? 0.2,
      ...(options.maxOutputTokens !== undefined
        ? { maxOutputTokens: options.maxOutputTokens }
        : {}),
      ...(options.responseMimeType
        ? { responseMimeType: options.responseMimeType }
        : {}),
    },
  };

  if (options.tools && options.tools.length > 0) {
    payload.tools = [{ functionDeclarations: options.tools }];
    payload.toolConfig = {
      functionCallingConfig: { mode: "AUTO" },
    };
  }

  return JSON.stringify(payload);
}

async function fetchGeminiWithRetry(
  endpoint: string,
  apiKey: string,
  requestBody: string,
  fetcher: typeof fetch,
  timeoutMs: number
): Promise<Response> {
  // Maximum 2 attempts total: initial request + 1 retry strictly on 5xx
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await fetcher(endpoint, {
        method: "POST",
        cache: "no-store",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: requestBody,
        signal: controller.signal,
      });

      if (res.status === 429) {
        // Never retry 429 on same model
        throw new GeminiClientError("AI_BUSY", "AI_BUSY", 503, 429, "E_RATE_429");
      }

      if (res.status >= 500 && res.status <= 599) {
        if (attempt === 0) {
          continue;
        }
        throw new GeminiClientError(
          res.status === 503 ? "AI_BUSY" : "AI_ERROR",
          "AI_ERROR",
          res.status === 503 ? 503 : 502,
          res.status,
          `E_HTTP_${res.status}`
        );
      }

      if (!res.ok) {
        if (await isQuotaExceededResponse(res)) {
          throw new GeminiClientError("AI_BUSY", "AI_BUSY", 503, res.status, "E_QUOTA");
        }
        throw new GeminiClientError(
          "AI_ERROR",
          `HTTP_${res.status}`,
          502,
          res.status,
          `E_HTTP_${res.status}`
        );
      }

      return res;
    } catch (err) {
      if (err instanceof GeminiClientError) {
        throw err;
      }
      const isAbort =
        err instanceof DOMException && err.name === "AbortError";
      throw new GeminiClientError(
        "AI_ERROR",
        isAbort ? "TIMEOUT" : "NETWORK_OR_STREAM_ERROR",
        isAbort ? 504 : 502,
        0,
        isAbort ? "E_TIMEOUT" : "E_PROVIDER"
      );
    } finally {
      clearTimeout(timer);
    }
  }

  throw new GeminiClientError("AI_ERROR", "AI_ERROR", 502);
}

async function streamGeminiTurnForModel(
  modelName: string,
  apiKey: string,
  options: GeminiCallOptions,
  requestBody: string,
  fetcher: typeof fetch,
  timeoutMs: number,
  onTextDelta?: (delta: string) => void
): Promise<GeminiTurnResult> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    modelName
  )}:streamGenerateContent?alt=sse`;

  const res = await fetchGeminiWithRetry(
    endpoint,
    apiKey,
    requestBody,
    fetcher,
    timeoutMs
  );

  const contentType = res.headers.get("content-type") ?? "";
  const isSse = contentType.includes("text/event-stream");

  if (!isSse || !res.body) {
    const json: unknown = await res.json().catch(() => null);
    const extracted = extractPartsFromCandidatePayload(json);
    const trimmed = extracted.text.trim();
    if (trimmed && extracted.functionCalls.length === 0 && onTextDelta) {
      onTextDelta(trimmed);
    }
    return {
      text: trimmed,
      functionCalls: extracted.functionCalls,
      modelParts: extracted.modelParts,
    };
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let accumulatedText = "";
  const collectedCalls: GeminiFunctionCall[] = [];
  const collectedParts: GeminiPart[] = [];

  const processLine = (rawLine: string) => {
    const line = rawLine.trim();
    if (!line.startsWith("data:")) return;
    const jsonStr = line.slice(5).trim();
    if (!jsonStr || jsonStr === "[DONE]") return;
    try {
      const parsed: unknown = JSON.parse(jsonStr);
      const chunk = extractPartsFromCandidatePayload(parsed);
      if (chunk.modelParts.length > 0) {
        collectedParts.push(...chunk.modelParts);
      }
      if (chunk.functionCalls.length > 0) {
        collectedCalls.push(...chunk.functionCalls);
      }
      if (chunk.text && chunk.functionCalls.length === 0) {
        accumulatedText += chunk.text;
        onTextDelta?.(chunk.text);
      }
    } catch {
      // ignore partial/non-JSON keepalive frame
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let newlineIdx = buffer.indexOf("\n");
    while (newlineIdx !== -1) {
      const line = buffer.slice(0, newlineIdx);
      buffer = buffer.slice(newlineIdx + 1);
      processLine(line);
      newlineIdx = buffer.indexOf("\n");
    }
  }
  if (buffer.trim()) {
    processLine(buffer);
  }

  return {
    text: accumulatedText.trim(),
    functionCalls: collectedCalls,
    modelParts: collectedParts,
  };
}

/**
 * Calls Gemini v1beta streamGenerateContent?alt=sse (or handles non-SSE JSON mocks gracefully).
 * Streams text deltas via onTextDelta while also supporting functionCall parts,
 * falling back to GEMINI_FALLBACK_MODEL if primary fails before emitting tokens.
 */
export async function streamGeminiTurn(
  options: GeminiCallOptions,
  onTextDelta?: (delta: string) => void
): Promise<GeminiTurnResult & { usedFallbackModel?: boolean }> {
  const { apiKey, model, fallbackModel } = getGeminiServerConfig();
  const fetcher = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? GEMINI_TIMEOUT_MS;
  const requestBody = buildGeminiRequestBody(options);

  let emittedAnyDelta = false;
  const trackedOnDelta = onTextDelta
    ? (delta: string) => {
        emittedAnyDelta = true;
        onTextDelta(delta);
      }
    : undefined;

  try {
    return await streamGeminiTurnForModel(
      model,
      apiKey,
      options,
      requestBody,
      fetcher,
      timeoutMs,
      trackedOnDelta
    );
  } catch (err) {
    if (!fallbackModel || emittedAnyDelta) {
      throw err;
    }
    const fallbackTurn = await streamGeminiTurnForModel(
      fallbackModel,
      apiKey,
      options,
      requestBody,
      fetcher,
      timeoutMs,
      trackedOnDelta
    );
    return { ...fallbackTurn, usedFallbackModel: true };
  }
}

async function generateContentForModel(
  modelName: string,
  apiKey: string,
  requestBody: string,
  fetcher: typeof fetch,
  timeoutMs: number
): Promise<string> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    modelName
  )}:generateContent`;

  const res = await fetchGeminiWithRetry(
    endpoint,
    apiKey,
    requestBody,
    fetcher,
    timeoutMs
  );

  const json: unknown = await res.json().catch(() => null);
  const text = extractPartsFromCandidatePayload(json).text.trim();
  if (!text) {
    throw new GeminiClientError("AI_ERROR", "AI_ERROR", 502);
  }
  return text;
}

/**
 * Calls Gemini v1beta generateContent with key in x-goog-api-key header,
 * 20s timeout, default safety settings, at most one retry on 5xx only,
 * and optional fallback to GEMINI_FALLBACK_MODEL when configured.
 */
export async function callGeminiGenerateContent(
  options: GeminiCallOptions
): Promise<string> {
  const { apiKey, model, fallbackModel } = getGeminiServerConfig();
  const fetcher = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? GEMINI_TIMEOUT_MS;
  const requestBody = buildGeminiRequestBody(options);

  try {
    return await generateContentForModel(
      model,
      apiKey,
      requestBody,
      fetcher,
      timeoutMs
    );
  } catch (err) {
    if (!fallbackModel) {
      throw err;
    }
    return generateContentForModel(
      fallbackModel,
      apiKey,
      requestBody,
      fetcher,
      timeoutMs
    );
  }
}
