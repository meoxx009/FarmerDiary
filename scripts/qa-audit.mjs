import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, "src");

function walkFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      out.push(...walkFiles(full));
    } else if (/\.(ts|tsx|js|jsx|mjs|css|json)$/.test(entry)) {
      out.push(full);
    }
  }
  return out;
}

const files = walkFiles(SRC_DIR);
const failures = [];

function rel(filePath) {
  return path.relative(ROOT, filePath).replaceAll("\\", "/");
}

function scanLines(filePath, predicate) {
  const content = readFileSync(filePath, "utf8");
  const lines = content.split(/\r?\n/);
  const matches = [];
  lines.forEach((line, idx) => {
    if (predicate(line, idx + 1, rel(filePath))) {
      matches.push({ file: rel(filePath), line: idx + 1, text: line.trim() });
    }
  });
  return matches;
}

// 1. No "Sources & About" or "/about" links inside src/ (redirect in next.config.ts only)
for (const file of files) {
  const hits = scanLines(file, (line) =>
    /Sources\s*&\s*About|["'`]\/about(["'`]|$)/i.test(line)
  );
  for (const h of hits) {
    failures.push(`[about-removal] ${h.file}:${h.line} -> ${h.text}`);
  }
}

// 2. No hardcoded ISO dates or hardcoded Season+Year outside season/, i18n/, data/, config/, __tests__/
for (const file of files) {
  const r = rel(file);
  if (
    r.includes("/__tests__/") ||
    r.startsWith("src/lib/season/") ||
    r.startsWith("src/i18n/") ||
    r.startsWith("src/data/") ||
    r.startsWith("src/config/")
  ) {
    continue;
  }
  const hits = scanLines(file, (line) =>
    /202[4-7]-\d{2}-\d{2}|(Kharif|Rabi|Zaid)\s+202[4-7]/i.test(line)
  );
  for (const h of hits) {
    failures.push(`[hardcoded-date] ${h.file}:${h.line} -> ${h.text}`);
  }
}

// 3. Colour audit: no orange, red, purple, gradient text, dark card backgrounds, or bg-warn fills
const FORBIDDEN_COLOR_RE =
  /\b(bg-red-|text-red-|bg-orange-|text-orange-|bg-purple-|text-purple-|bg-clip-text|bg-black|bg-slate-900|bg-zinc-900|bg-warn\b)/;

for (const file of files) {
  const r = rel(file);
  if (r.includes("/__tests__/")) continue;
  const hits = scanLines(file, (line) => {
    if (!FORBIDDEN_COLOR_RE.test(line)) return false;
    // Allow gradient divider lines that aren't text gradients
    if (line.includes("bg-gradient-to-r from-transparent")) return false;
    // Allow design system palette swatch demo card for --warn token on /design
    if (r === "src/components/design/tokens-and-typo.tsx" && line.includes('cssVar: "--warn"')) {
      return false;
    }
    return true;
  });
  for (const h of hits) {
    failures.push(`[colour-token] ${h.file}:${h.line} -> ${h.text}`);
  }
}

// 4. Forbidden copy audit in UI, i18n, and AI providers ("will earn", "sure profit", "guaranteed" outside "not guaranteed")
const FORBIDDEN_COPY_RE = /\b(will\s+earn|sure\s+profit|guaranteed)\b/i;
for (const file of files) {
  const r = rel(file);
  if (r.includes("/__tests__/")) continue;
  if (
    !r.startsWith("src/app/") &&
    !r.startsWith("src/components/") &&
    !r.startsWith("src/i18n/") &&
    !r.startsWith("src/lib/ai/") &&
    !r.startsWith("src/lib/engine/planner/")
  ) {
    continue;
  }
  const hits = scanLines(file, (line) => {
    if (!FORBIDDEN_COPY_RE.test(line)) return false;
    // Allowed only inside explicit "not guaranteed", prompt prohibitions, or regex sanitizer definitions
    if (
      /not guaranteed|never use|forbidden|FORBIDDEN|guaranteed\\b|"q": "Is advice guaranteed\?"/i.test(
        line
      )
    ) {
      return false;
    }
    return true;
  });
  for (const h of hits) {
    failures.push(`[forbidden-copy] ${h.file}:${h.line} -> ${h.text}`);
  }
}

// 5. Required AIDisclaimer and Data Stamp static presence checks on active feature modules
const REQUIRED_COMPONENTS = [
  { file: "src/components/home/decision-card.tsx", token: "AIDisclaimer" },
  { file: "src/components/profit/profit-suggestion-card.tsx", token: "AIDisclaimer" },
  { file: "src/components/advice/advice-workspace.tsx", token: "AIDisclaimer" },
  { file: "src/components/disease/disease-result-cards.tsx", token: "AIDisclaimer" },
  { file: "src/components/planner/planner-workspace.tsx", token: "AIDisclaimer" },
  { file: "src/components/chat/chat-workspace.tsx", token: "AIDisclaimer" },
  { file: "src/components/home/latest-price-tile.tsx", token: "LastUpdated" },
  { file: "src/components/prices/govt-mandi-tab.tsx", token: "LastUpdated" },
  { file: "src/components/profit/city-mandis-panel.tsx", token: "LastUpdated" },
  { file: "src/components/advice/advice-workspace.tsx", token: "LastUpdated" },
  { file: "src/components/warehouse/warehouse-card.tsx", token: "LastUpdated" },
  { file: "src/components/weather/weather-workspace.tsx", token: "LastUpdated" },
  { file: "src/components/planner/ranked-crop-card.tsx", token: "LastUpdated" },
];

for (const req of REQUIRED_COMPONENTS) {
  const full = path.join(ROOT, req.file);
  const content = readFileSync(full, "utf8");
  if (!content.includes(req.token)) {
    failures.push(`[missing-stamp] ${req.file} does not reference ${req.token}`);
  }
}

if (failures.length > 0) {
  console.error("QA AUDIT FAILED:");
  for (const f of failures) {
    console.error(" -", f);
  }
  process.exit(1);
}

console.log(
  `QA AUDIT PASSED: ${files.length} files scanned across about-removal, hardcoded-dates, colour-tokens, forbidden-copy, and disclaimer/source stamps.`
);
