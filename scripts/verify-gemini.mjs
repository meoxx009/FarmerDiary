const TIMEOUT_MS = 10_000;
const apiKey = (process.env.GEMINI_API_KEY ?? "").trim();

function redact(text) {
  let out = String(text ?? "");
  if (apiKey) out = out.split(apiKey).join("***");
  return out.replace(/key=[^&\s]+/gi, "key=***");
}

function scoreFlashModel(modelName) {
  // Prefer stable versioned flash models over experimental/lite/thinking previews, highest version first
  const short = modelName.replace(/^models\//, "");
  const verMatch = short.match(/gemini-(\d+)\.(\d+)/i);
  const major = verMatch ? Number(verMatch[1]) : 0;
  const minor = verMatch ? Number(verMatch[2]) : 0;
  const isExp = /exp|experimental/i.test(short) ? 0 : 1;
  const isPreview = /preview|latest/i.test(short) ? 0 : 1;
  const isLite = /lite|8b/i.test(short) ? 0 : 1;
  const isPlainFlash = /^gemini-\d+\.\d+-flash$/i.test(short) ? 1 : 0;
  return major * 10000 + minor * 1000 + isPlainFlash * 100 + isExp * 20 + isPreview * 10 + isLite * 5;
}

async function fetchWithTimeout(url, init) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const start = Date.now();
    const res = await fetch(url, { ...init, signal: controller.signal });
    const latencyMs = Date.now() - start;
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
    return { ok: res.ok, status: res.status, latencyMs, json };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      latencyMs: 0,
      json: null,
      error: redact(err instanceof Error ? err.message : String(err)),
    };
  } finally {
    clearTimeout(timer);
  }
}

async function main() {
  console.log("=== STEP 4: GEMINI VERIFY ===");
  console.log(
    `- GEMINI_API_KEY: ${apiKey ? `set (length=${apiKey.length})` : "missing (length=0)"}`
  );

  if (!apiKey) {
    console.log("- Result: FAIL (GEMINI_API_KEY missing)");
    process.exitCode = 1;
    return;
  }

  const listRes = await fetchWithTimeout(
    "https://generativelanguage.googleapis.com/v1beta/models",
    {
      method: "GET",
      headers: { "x-goog-api-key": apiKey },
    }
  );
  console.log(`- GET /v1beta/models -> HTTP ${listRes.status} (${listRes.latencyMs}ms)`);

  if (!listRes.ok || !Array.isArray(listRes.json?.models)) {
    const isQuota = listRes.status === 429;
    console.log(
      `- Model list error: ${isQuota ? "quota (HTTP 429)" : redact(listRes.json?.error?.message ?? listRes.error ?? "request failed")}`
    );
    process.exitCode = 1;
    return;
  }

  const flashCandidates = listRes.json.models
    .filter(
      (m) =>
        typeof m?.name === "string" &&
        /flash/i.test(m.name) &&
        Array.isArray(m.supportedGenerationMethods) &&
        m.supportedGenerationMethods.includes("generateContent") &&
        !/image|tts|audio|live|robotics/i.test(m.name)
    )
    .sort((a, b) => scoreFlashModel(b.name) - scoreFlashModel(a.name));

  const chosen = flashCandidates[0]?.name?.replace(/^models\//, "");
  if (!chosen) {
    console.log("- Chosen Flash model: NONE FOUND -> FAIL");
    process.exitCode = 1;
    return;
  }

  console.log(`- Chosen Flash model: ${chosen}`);

  const genRes = await fetchWithTimeout(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(chosen)}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: "Reply with OK" }] }],
      }),
    }
  );

  console.log(
    `- POST generateContent -> HTTP ${genRes.status} (${genRes.latencyMs}ms)`
  );

  if (!genRes.ok) {
    const errMsg = redact(genRes.json?.error?.message ?? genRes.error ?? "");
    const isQuota =
      genRes.status === 429 || /quota|resource_exhausted|rate/i.test(errMsg);
    console.log(
      `- Status detail: ${isQuota ? `quota (${errMsg})` : errMsg || "failed"}`
    );
    if (!isQuota) {
      process.exitCode = 1;
    }
  }

  console.log(`GEMINI_MODEL=${chosen}`);
}

main();
