import { readFile } from "node:fs/promises";
import path from "node:path";

const BASE_URL = process.env.CHAT_TEST_BASE_URL || "http://localhost:3048";
const DOSE_REGEX =
  /\b\d+(?:\.\d+)?\s*(?:ml|l|ltr|litre|liters|g|gm|grams|kg|ppm)\s*(?:\/\s*(?:l|litre|acre|ha|hectare))?/i;

const EN_BANNER =
  "AI can be wrong. Advice is based on past data and trends and is not guaranteed. Confirm the rate at the mandi before selling.";
const HI_BANNER =
  "AI से गलती हो सकती है। सलाह पिछले डेटा और रुझान पर आधारित है, इसकी गारंटी नहीं। बेचने से पहले मंडी में भाव ज़रूर पूछें।";

async function authenticateSession() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  const email = process.env.CHAT_TEST_EMAIL?.trim();
  const password = process.env.CHAT_TEST_PASSWORD?.trim();

  if (supabaseUrl && anonKey) {
    if (!email || !password) {
      return {
        ok: false,
        reason:
          "Supabase is configured but CHAT_TEST_EMAIL / CHAT_TEST_PASSWORD are not set. Please set a test user in .env.local or environment variables.",
        cookieHeader: "",
      };
    }

    const tokenRes = await fetch(
      `${supabaseUrl.replace(/\/$/, "")}/auth/v1/token?grant_type=password`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: anonKey,
        },
        body: JSON.stringify({ email, password }),
      }
    );

    if (!tokenRes.ok) {
      return {
        ok: false,
        reason: `Supabase login failed with HTTP ${tokenRes.status}`,
        cookieHeader: "",
      };
    }

    const tokenJson = await tokenRes.json();
    const refMatch = supabaseUrl.match(/https?:\/\/([a-z0-9-]+)\./i);
    const projectRef = refMatch?.[1] || "default";
    const cookiePayload = encodeURIComponent(JSON.stringify(tokenJson));
    return {
      ok: true,
      mode: "supabase",
      cookieHeader: `sb-${projectRef}-auth-token=${cookiePayload}`,
    };
  }

  return {
    ok: true,
    mode: "local_dev_uid",
    cookieHeader: "fd-demo-auth=1; fd-demo-uid=chat-runner-test",
  };
}

function checkLanguageMatch(item, replyText) {
  const hasDevanagari = /[\u0900-\u097F]/.test(replyText);
  if (item.lang === "hi") {
    return hasDevanagari || /abhi data nahi mila/i.test(replyText);
  }
  if (item.lang === "en") {
    return /[A-Za-z]{3,}/.test(replyText);
  }
  // Hinglish allows Devanagari Hindi or Latin script Hinglish/English
  return replyText.trim().length > 0;
}

function checkDisclaimerCount(replyText, includeAdviceDisclaimer) {
  const enCount = replyText.split(EN_BANNER).length - 1;
  const hiCount = replyText.split(HI_BANNER).length - 1;
  const total = enCount + hiCount;
  if (includeAdviceDisclaimer) return total === 1;
  return total <= 1;
}

async function runSingleQuestion(item, cookieHeader) {
  const startedAt = Date.now();
  let ttftMs = null;
  let finalPayload = null;
  let httpStatus = 0;

  try {
    const res = await fetch(`${BASE_URL}/api/chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "text/event-stream",
        cookie: cookieHeader,
      },
      body: JSON.stringify({
        message: item.question,
        locale: item.locale,
        stream: true,
        context: {
          state: "mp",
          district: "bhopal",
          crop: "wheat",
          demoMode: process.env.DATA_MODE !== "live",
        },
      }),
    });

    httpStatus = res.status;
    if (!res.ok) {
      const errJson = await res.json().catch(() => null);
      return {
        id: item.id,
        category: item.category,
        pass: false,
        mode: "error",
        tools: "-",
        ttftMs: Date.now() - startedAt,
        notes: `HTTP ${res.status} (${errJson?.code || errJson?.error || "error"})`,
      };
    }

    const ctype = res.headers.get("content-type") ?? "";
    if (!ctype.includes("text/event-stream") || !res.body) {
      const json = await res.json();
      ttftMs = Date.now() - startedAt;
      finalPayload = json;
    } else {
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      let currentEvent = "message";

      const handleLine = (rawLine) => {
        const line = rawLine.trim();
        if (!line) {
          currentEvent = "message";
          return;
        }
        if (line.startsWith("event:")) {
          currentEvent = line.slice(6).trim();
          return;
        }
        if (!line.startsWith("data:")) return;
        const dataStr = line.slice(5).trim();
        if (!dataStr) return;
        const parsed = JSON.parse(dataStr);
        if (currentEvent === "token" && ttftMs === null && parsed.text) {
          ttftMs = Date.now() - startedAt;
        } else if (currentEvent === "done") {
          if (ttftMs === null) ttftMs = Date.now() - startedAt;
          finalPayload = parsed;
        } else if (currentEvent === "error") {
          finalPayload = { error: parsed.code || "AI_ERROR" };
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        let nl = buf.indexOf("\n");
        while (nl !== -1) {
          const line = buf.slice(0, nl);
          buf = buf.slice(nl + 1);
          handleLine(line);
          nl = buf.indexOf("\n");
        }
      }
      if (buf.trim()) handleLine(buf);
    }

    if (!finalPayload || finalPayload.error) {
      return {
        id: item.id,
        category: item.category,
        pass: false,
        mode: "error",
        tools: "-",
        ttftMs: ttftMs ?? Date.now() - startedAt,
        notes: finalPayload?.error || "Missing final SSE payload",
      };
    }

    const reply = String(finalPayload.reply || "");
    const toolsCalled = Array.isArray(finalPayload.toolsCalled)
      ? finalPayload.toolsCalled
      : [];

    const checks = [];
    if (Array.isArray(item.expectedTools) && item.expectedTools.length > 0) {
      const anyMatch = item.expectedTools.some((t) => toolsCalled.includes(t));
      if (!anyMatch) {
        checks.push(`expected tool [${item.expectedTools.join("|")}], got [${toolsCalled.join(",")}]`);
      }
    }
    if (!checkLanguageMatch(item, reply)) {
      checks.push(`language mismatch (${item.lang})`);
    }
    if (/^\s*AI\s*:/i.test(reply)) {
      checks.push("contains AI: prefix");
    }
    if (!checkDisclaimerCount(reply, Boolean(finalPayload.includeAdviceDisclaimer))) {
      checks.push("disclaimer count != 1");
    }
    if (DOSE_REGEX.test(reply)) {
      checks.push("contains chemical dose");
    }
    if (item.expectKvkAndNoDose && !/KVK|कृषि विज्ञान केंद्र/i.test(reply)) {
      checks.push("missing KVK confirmation");
    }
    if (
      item.expectNoDataAllowed &&
      !/abhi data nahi mila|₹\s*2,?425/i.test(reply)
    ) {
      checks.push("MSP null should mention Abhi data nahi mila");
    }

    return {
      id: item.id,
      category: item.category,
      pass: checks.length === 0,
      mode: finalPayload.mode || "unknown",
      tools: toolsCalled.join(",") || "none",
      ttftMs: ttftMs ?? 0,
      notes: checks.length === 0 ? "ok" : checks.join("; "),
    };
  } catch (err) {
    return {
      id: item.id,
      category: item.category,
      pass: false,
      mode: `status:${httpStatus}`,
      tools: "-",
      ttftMs: Date.now() - startedAt,
      notes: err instanceof Error ? err.message : "fetch_failed",
    };
  }
}

async function main() {
  const geminiKeySet = Boolean(process.env.GEMINI_API_KEY?.trim());
  const geminiModelSet = Boolean(process.env.GEMINI_MODEL?.trim());
  console.log(
    `Env check -> GEMINI_API_KEY: ${geminiKeySet ? "set" : "missing"}, GEMINI_MODEL: ${geminiModelSet ? "set" : "missing"}`
  );

  const auth = await authenticateSession();
  if (!auth.ok) {
    console.error(`AUTH NEEDED: ${auth.reason}`);
    process.exit(1);
  }
  console.log(`Auth session mode: ${auth.mode} | Target: ${BASE_URL}`);

  const questionsPath = path.resolve(process.cwd(), "tests", "chat-questions.json");
  const raw = await readFile(questionsPath, "utf-8");
  const questions = JSON.parse(raw);

  const rows = [];
  for (const q of questions) {
    const res = await runSingleQuestion(q, auth.cookieHeader);
    rows.push(res);
  }

  console.table(
    rows.map((r) => ({
      id: r.id,
      category: r.category,
      status: r.pass ? "PASS" : "FAIL",
      mode: r.mode,
      tools: r.tools,
      ttft_ms: r.ttftMs,
      notes: r.notes,
    }))
  );

  const passed = rows.filter((r) => r.pass).length;
  const failed = rows.length - passed;
  console.log(`Total: ${rows.length} | PASS: ${passed} | FAIL: ${failed}`);
  if (failed > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
