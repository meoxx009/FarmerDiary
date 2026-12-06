import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

const REQUIRED_GROUPS = [
  { name: "NEXT_PUBLIC_SUPABASE_URL", serverOnly: false },
  { name: "NEXT_PUBLIC_SUPABASE_ANON_KEY", serverOnly: false },
  { name: "SUPABASE_SERVICE_ROLE_KEY", serverOnly: true },
  { name: "NEXT_PUBLIC_ALLOW_GUEST", serverOnly: false },
  { name: "DATA_GOV_API_KEY", serverOnly: true },
  { name: "DATA_GOV_RESOURCE_ID", serverOnly: false },
  { name: "GEMINI_API_KEY", serverOnly: true },
  { name: "GEMINI_MODEL", serverOnly: false },
  { name: "GEMINI_FALLBACK_MODEL", serverOnly: false },
  { name: "CRON_SECRET", serverOnly: true },
  { name: "RESEND_API_KEY", serverOnly: true },
];

const SERVER_ONLY_BASENAMES = new Set(
  REQUIRED_GROUPS.filter((g) => g.serverOnly).map((g) => g.name)
);

function parseRawEnvFile(filePath) {
  const entries = new Map();
  if (!existsSync(filePath)) return entries;
  const raw = readFileSync(filePath, "utf8");
  for (const line of raw.split(/\n/)) {
    const hasCr = line.endsWith("\r");
    const cleanLine = hasCr ? line.slice(0, -1) : line;
    if (!cleanLine.trim() || cleanLine.trim().startsWith("#")) continue;
    const eqIdx = cleanLine.indexOf("=");
    if (eqIdx <= 0) continue;
    const key = cleanLine.slice(0, eqIdx).trim();
    const val = cleanLine.slice(eqIdx + 1);
    entries.set(key, { val, hasCr });
  }
  return entries;
}

function collectFlags(name, envVal, rawEntry) {
  const flags = [];
  if (name.startsWith("NEXT_PUBLIC_") && SERVER_ONLY_BASENAMES.has(name.replace(/^NEXT_PUBLIC_/, ""))) {
    flags.push("SERVER_ONLY_WITH_NEXT_PUBLIC_PREFIX");
  }
  if (rawEntry && rawEntry.hasCr) {
    // Check CRLF line ending only if value has unstripped \r or trailing whitespace
    if (rawEntry.val.endsWith(" ") || rawEntry.val.endsWith("\t")) {
      flags.push("trailing-whitespace");
    }
  }
  const sourceVal = rawEntry ? rawEntry.val : envVal ?? "";
  if (sourceVal.length > 0) {
    if (/^\s|\s$/.test(sourceVal)) {
      flags.push("leading/trailing-whitespace");
    }
    if (/^["'].*["']$/.test(sourceVal.trim())) {
      flags.push("wrapped-in-quotes");
    }
    if (/[\r\n]$/.test(envVal ?? "")) {
      flags.push("trailing-newline");
    }
    if (/PASTE|your-/i.test(sourceVal)) {
      flags.push("placeholder-value");
    }
  }
  return flags;
}

function walkFiles(dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) out.push(...walkFiles(full));
    else if (/\.(ts|tsx|js|jsx|mjs)$/.test(entry)) out.push(full);
  }
  return out;
}

function main() {
  const envLocalPath = path.join(process.cwd(), ".env.local");
  const rawEntries = parseRawEnvFile(envLocalPath);

  console.log("=== STEP 1: ENV INVENTORY ===");
  let hasFlaggedError = false;

  for (const item of REQUIRED_GROUPS) {
    const rawEntry = rawEntries.get(item.name);
    const envVal = process.env[item.name] ?? "";
    const trimmed = envVal.trim();
    const status = trimmed ? "set" : "missing";
    const flags = collectFlags(item.name, envVal, rawEntry);

    if (
      flags.some(
        (f) => f === "SERVER_ONLY_WITH_NEXT_PUBLIC_PREFIX" || f === "placeholder-value"
      )
    ) {
      hasFlaggedError = true;
    }

    const flagText = flags.length > 0 ? ` | flags: ${flags.join(", ")}` : "";
    console.log(
      `- ${item.name}${item.serverOnly ? " (server only)" : ""}: ${status} (length=${envVal.length})${flagText}`
    );
  }

  // Also check for disallowed NEXT_PUBLIC_<SERVER_ONLY> variables in .env.local or src/
  const badPublicMatches = [];
  for (const [k] of rawEntries) {
    if (k.startsWith("NEXT_PUBLIC_")) {
      const base = k.replace(/^NEXT_PUBLIC_/, "");
      if (SERVER_ONLY_BASENAMES.has(base)) {
        badPublicMatches.push(`.env.local:${k}`);
      }
    }
  }
  const srcFiles = walkFiles(path.join(process.cwd(), "src"));
  for (const f of srcFiles) {
    const content = readFileSync(f, "utf8");
    for (const sName of SERVER_ONLY_BASENAMES) {
      if (content.includes(`NEXT_PUBLIC_${sName}`)) {
        badPublicMatches.push(`${path.relative(process.cwd(), f)}:NEXT_PUBLIC_${sName}`);
      }
    }
  }

  console.log(
    `- Server-only NEXT_PUBLIC_ prefix violations: ${badPublicMatches.length}${badPublicMatches.length ? ` (${badPublicMatches.join(", ")})` : ""}`
  );

  if (rawEntries.has("DATA_GOV_IN_API_KEY") && !rawEntries.has("DATA_GOV_API_KEY")) {
    console.log(
      `- Note: DATA_GOV_IN_API_KEY found in .env.local (set=${Boolean((process.env.DATA_GOV_IN_API_KEY ?? "").trim())}, length=${(process.env.DATA_GOV_IN_API_KEY ?? "").length}); expected name is DATA_GOV_API_KEY.`
    );
  }

  if (hasFlaggedError || badPublicMatches.length > 0) {
    process.exitCode = 1;
  }
}

main();
