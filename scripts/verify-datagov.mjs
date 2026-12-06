import { writeFileSync } from "node:fs";
import path from "node:path";

const TIMEOUT_MS = 10_000;

const rawApiKey =
  process.env.DATA_GOV_API_KEY?.trim() ||
  process.env.DATA_GOV_IN_API_KEY?.trim() ||
  "";
const keyVarName = process.env.DATA_GOV_API_KEY?.trim()
  ? "DATA_GOV_API_KEY"
  : process.env.DATA_GOV_IN_API_KEY?.trim()
    ? "DATA_GOV_IN_API_KEY"
    : "DATA_GOV_API_KEY/DATA_GOV_IN_API_KEY";
const resourceId = process.env.DATA_GOV_RESOURCE_ID?.trim() || "";

function redact(text) {
  let out = String(text ?? "");
  if (rawApiKey) {
    out = out.split(rawApiKey).join("***");
  }
  out = out.replace(/api-key=[^&\s]+/gi, "api-key=***");
  return out;
}

function maskUrl(urlStr) {
  return redact(urlStr);
}

async function fetchJsonWithTimeout(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
    return { ok: res.ok, status: res.status, json, rawLength: text.length };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      json: null,
      error: redact(err instanceof Error ? err.message : String(err)),
    };
  } finally {
    clearTimeout(timer);
  }
}

function detectDateFormat(val) {
  if (typeof val !== "string") return `non-string (${typeof val})`;
  const s = val.trim();
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(s)) return `dd/mm/yyyy (example: ${s})`;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return `yyyy-mm-dd (example: ${s})`;
  if (/^\d{2}-\d{2}-\d{4}$/.test(s)) return `dd-mm-yyyy (example: ${s})`;
  return `other (${s})`;
}

async function main() {
  const apiKeyStatus = rawApiKey ? `set (length ${rawApiKey.length})` : "missing";
  const resIdStatus = resourceId ? `set (length ${resourceId.length})` : "missing";

  console.log(`Env ${keyVarName}: ${apiKeyStatus}`);
  console.log(`Env DATA_GOV_RESOURCE_ID: ${resIdStatus}`);

  const lines = [
    "# data.gov.in Mandi API Verification Report (Phase A)",
    "",
    "## 1. Environment Check",
    `- API Key (${keyVarName}): **${apiKeyStatus}**`,
    `- \`DATA_GOV_RESOURCE_ID\`: **${resIdStatus}**`,
    "",
  ];

  if (!rawApiKey || !resourceId) {
    lines.push(
      "## STOP CONDITION HIT",
      "Missing API key (`DATA_GOV_API_KEY` / `DATA_GOV_IN_API_KEY`) or `DATA_GOV_RESOURCE_ID` in `.env.local`.",
      "Cannot query data.gov.in without both variables set."
    );
    writeFileSync(
      path.join(process.cwd(), "docs", "DATAGOV-VERIFY.md"),
      lines.join("\n") + "\n",
      "utf8"
    );
    console.error("STOP CONDITION: Missing credentials in .env.local. Wrote docs/DATAGOV-VERIFY.md.");
    process.exit(1);
  }

  const baseEndpoint = `https://api.data.gov.in/resource/${encodeURIComponent(resourceId)}`;
  lines[lines.length - 1] = `- Resource ID: \`${resourceId}\``;
  lines.push("");

  // Step 2: Basic call, no filter, limit=5
  const basicUrl = `${baseEndpoint}?api-key=${encodeURIComponent(rawApiKey)}&format=json&limit=5`;
  const basic = await fetchJsonWithTimeout(basicUrl);
  const records = Array.isArray(basic.json?.records) ? basic.json.records : null;

  lines.push(
    "## 2. Basic Call (No Filter, `limit=5`)",
    `- Masked URL: \`${maskUrl(basicUrl)}\``,
    `- HTTP Status: \`${basic.status}\`${basic.error ? ` (error: ${basic.error})` : ""}`,
    `- Valid JSON: \`${basic.json !== null}\``,
    `- \`records\` array present: \`${Array.isArray(records)}\` (count: \`${records ? records.length : 0}\`)`,
    ""
  );

  if (
    !basic.ok ||
    basic.status === 401 ||
    basic.status === 403 ||
    basic.status === 404 ||
    basic.status === 429 ||
    basic.status >= 500 ||
    basic.status === 0 ||
    !Array.isArray(records) ||
    records.length === 0
  ) {
    lines.push(
      "## STOP CONDITION HIT",
      `- Failed at basic call: HTTP \`${basic.status}\`, error=\`${basic.error ?? "empty_or_invalid_records"}\`, message=\`${redact(basic.json?.message ?? basic.json?.error ?? "")}\``
    );
    writeFileSync(
      path.join(process.cwd(), "docs", "DATAGOV-VERIFY.md"),
      lines.join("\n") + "\n",
      "utf8"
    );
    console.error(
      `STOP CONDITION: HTTP ${basic.status}, records=${records ? records.length : "missing"}. Wrote docs/DATAGOV-VERIFY.md.`
    );
    process.exit(1);
  }

  // Step 3: Top-level fields
  const topKeys = Object.keys(basic.json).map((k) => {
    const v = basic.json[k];
    if (k === "records") return `\`records\` (Array[${v.length}])`;
    if (k === "field") return `\`field\` (Array[${Array.isArray(v) ? v.length : typeof v}])`;
    return `\`${k}\`: \`${JSON.stringify(v).slice(0, 120)}\``;
  });
  lines.push("## 3. Top-Level Response Fields", ...topKeys.map((x) => `- ${x}`), "");

  // Step 4: Sample record & exact field names
  const sample = records[0];
  const recordKeys = Object.keys(sample);
  lines.push(
    "## 4. Exact Record Fields & Sample Record",
    `- Field names: ${recordKeys.map((k) => `\`${k}\``).join(", ")}`,
    "```json",
    redact(JSON.stringify(sample, null, 2)),
    "```",
    ""
  );

  // Step 5: arrival_date format
  const dateFieldKey =
    recordKeys.find((k) => k.toLowerCase().includes("arrival")) ??
    recordKeys.find((k) => k.toLowerCase().includes("date"));
  const dateFormatDesc = dateFieldKey
    ? detectDateFormat(sample[dateFieldKey])
    : "NOT FOUND";
  lines.push(
    "## 5. `arrival_date` Format",
    `- Date field: \`${dateFieldKey ?? "none"}\``,
    `- Detected format: \`${dateFormatDesc}\``,
    ""
  );

  // Step 6: Price field names & unit
  const priceKeys = recordKeys.filter((k) => /price|min|max|modal/i.test(k));
  const fieldMeta = Array.isArray(basic.json.field) ? basic.json.field : [];
  const unitMeta = fieldMeta.filter((f) =>
    /unit|price/i.test(`${f?.id ?? ""} ${f?.name ?? ""}`)
  );
  const hasUsablePrice =
    priceKeys.length > 0 &&
    priceKeys.some((k) => Number.isFinite(Number(sample[k])));

  lines.push(
    "## 6. Price Fields & Unit Metadata",
    `- Price-related keys: ${priceKeys.map((k) => `\`${k}\``).join(", ") || "NONE"}`,
    `- Field metadata: ${unitMeta.length > 0 ? redact(JSON.stringify(unitMeta)) : "unit not stated"}`,
    ""
  );

  if (!hasUsablePrice) {
    lines.push("## STOP CONDITION HIT", "No usable numeric price fields found in sample record.");
    writeFileSync(
      path.join(process.cwd(), "docs", "DATAGOV-VERIFY.md"),
      lines.join("\n") + "\n",
      "utf8"
    );
    console.error("STOP CONDITION: No usable price fields. Wrote docs/DATAGOV-VERIFY.md.");
    process.exit(1);
  }

  // Step 7: Filter syntax variants
  const stateKey = recordKeys.find((k) => /^state$/i.test(k)) ?? "state";
  const commKey = recordKeys.find((k) => /^commodity$/i.test(k)) ?? "commodity";
  const filterVariants = [
    {
      label: `filters[${stateKey}] & filters[${commKey}]`,
      params: `filters[${stateKey}]=${encodeURIComponent("Madhya Pradesh")}&filters[${commKey}]=${encodeURIComponent("Wheat")}`,
    },
    {
      label: `filters[${stateKey}.keyword] & filters[${commKey}.keyword]`,
      params: `filters[${stateKey}.keyword]=${encodeURIComponent("Madhya Pradesh")}&filters[${commKey}.keyword]=${encodeURIComponent("Wheat")}`,
    },
    {
      label: "filters[State] & filters[Commodity]",
      params: `filters[State]=${encodeURIComponent("Madhya Pradesh")}&filters[Commodity]=${encodeURIComponent("Wheat")}`,
    },
    {
      label: "filters[State.keyword] & filters[Commodity.keyword]",
      params: `filters[State.keyword]=${encodeURIComponent("Madhya Pradesh")}&filters[Commodity.keyword]=${encodeURIComponent("Wheat")}`,
    },
    {
      label: "filters[state_name] & filters[commodity_name]",
      params: `filters[state_name]=${encodeURIComponent("Madhya Pradesh")}&filters[commodity_name]=${encodeURIComponent("Wheat")}`,
    },
  ];

  const filterResults = [];
  let workingFilterPrefix = null;
  for (const fv of filterVariants) {
    const testUrl = `${baseEndpoint}?api-key=${encodeURIComponent(rawApiKey)}&format=json&limit=5&${fv.params}`;
    const r = await fetchJsonWithTimeout(testUrl);
    const cnt = Array.isArray(r.json?.records) ? r.json.records.length : 0;
    const works = r.ok && cnt > 0;
    if (works && !workingFilterPrefix) {
      workingFilterPrefix = fv.label;
    }
    filterResults.push(
      `- \`${fv.label}\`: HTTP \`${r.status}\`, records=\`${cnt}\` -> **${works ? "WORKS" : "FAILED / EMPTY"}**`
    );
  }

  lines.push("## 7. Filter Syntax Matrix (`Madhya Pradesh` + `Wheat`)", ...filterResults, "");

  // Determine filter template from working syntax
  const useKeywordSuffix = workingFilterPrefix?.includes(".keyword") ?? false;
  const filterStateKey = useKeywordSuffix ? `${stateKey}.keyword` : stateKey;
  const filterCommKey = useKeywordSuffix ? `${commKey}.keyword` : commKey;

  // Step 8: Pagination (offset + largest limit)
  const pageA = await fetchJsonWithTimeout(
    `${baseEndpoint}?api-key=${encodeURIComponent(rawApiKey)}&format=json&limit=5&offset=0`
  );
  const pageB = await fetchJsonWithTimeout(
    `${baseEndpoint}?api-key=${encodeURIComponent(rawApiKey)}&format=json&limit=5&offset=5`
  );
  const keyA = JSON.stringify(pageA.json?.records?.[0] ?? null);
  const keyB = JSON.stringify(pageB.json?.records?.[0] ?? null);
  const offsetWorks = Boolean(pageA.ok && pageB.ok && keyA !== keyB);

  const limitTests = [];
  for (const lim of [100, 500, 1000]) {
    const r = await fetchJsonWithTimeout(
      `${baseEndpoint}?api-key=${encodeURIComponent(rawApiKey)}&format=json&limit=${lim}`
    );
    const cnt = Array.isArray(r.json?.records) ? r.json.records.length : 0;
    limitTests.push(`\`limit=${lim}\`: HTTP \`${r.status}\`, returned \`${cnt}\``);
  }

  lines.push(
    "## 8. Pagination & Max Limit",
    `- \`offset\` works (\`offset=0\` != \`offset=5\`): \`${offsetWorks}\``,
    ...limitTests.map((t) => `- ${t}`),
    ""
  );

  // Step 9: Latest arrival_date & total row count
  const largeCheck = await fetchJsonWithTimeout(
    `${baseEndpoint}?api-key=${encodeURIComponent(rawApiKey)}&format=json&limit=100`
  );
  const sampleDates = (largeCheck.json?.records ?? [])
    .map((r) => (dateFieldKey ? r[dateFieldKey] : null))
    .filter(Boolean);

  lines.push(
    "## 9. Latest `arrival_date` & Total Row Count",
    `- API \`total\`: \`${basic.json?.total ?? "not stated"}\``,
    `- Sample \`arrival_date\` values in batch: ${[...new Set(sampleDates)].slice(0, 8).join(", ") || "none"}`,
    ""
  );

  // Step 10: Commodity spellings for target app crops
  const cropCandidates = [
    { appId: "wheat", appLabel: "Wheat", candidates: ["Wheat"] },
    {
      appId: "paddy",
      appLabel: "Paddy (Dhan)",
      candidates: ["Paddy(Dhan)(Common)", "Paddy(Dhan)", "Paddy", "Paddy(Dhan)(Basmati)"],
    },
    { appId: "rice", appLabel: "Rice", candidates: ["Rice"] },
    { appId: "maize", appLabel: "Maize", candidates: ["Maize"] },
    {
      appId: "bajra",
      appLabel: "Bajra (Pearl Millet)",
      candidates: ["Bajra(Pearl Millet/Cumbu)", "Bajra", "Pearl Millet"],
    },
  ];

  const cropLines = [];
  for (const crop of cropCandidates) {
    let matchedName = "NOT FOUND";
    for (const candidate of crop.candidates) {
      const qUrl = `${baseEndpoint}?api-key=${encodeURIComponent(rawApiKey)}&format=json&limit=3&filters[${filterCommKey}]=${encodeURIComponent(candidate)}`;
      const r = await fetchJsonWithTimeout(qUrl);
      if (r.ok && Array.isArray(r.json?.records) && r.json.records.length > 0) {
        matchedName = r.json.records[0][commKey] ?? candidate;
        break;
      }
    }
    cropLines.push(`- ${crop.appLabel} (\`${crop.appId}\`): **${matchedName}**`);
  }

  lines.push("## 10. Commodity Spelling Map", ...cropLines, "");

  writeFileSync(
    path.join(process.cwd(), "docs", "DATAGOV-VERIFY.md"),
    lines.join("\n") + "\n",
    "utf8"
  );
  console.log("PHASE A PASSED! Report written cleanly to docs/DATAGOV-VERIFY.md.");
}

main().catch((err) => {
  console.error("Verify failed:", redact(err instanceof Error ? err.message : String(err)));
  process.exit(1);
});
