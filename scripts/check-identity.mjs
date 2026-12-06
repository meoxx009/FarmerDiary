import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const EXCLUDE_DIRS = new Set([
  "node_modules",
  ".next",
  ".git",
  "playwright-report",
  "test-results",
]);
const BINARY_EXT = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".ico",
  ".woff",
  ".woff2",
  ".pdf",
]);

// Patterns encoded so static text searches on the guard script do not self-match
const ENCODED_PATTERNS = [
  "Ynl0ZSA/YnJhaW5zPw==",
  "XGJvaXN0XGI=",
  "XGJhYmhpbmF2XGI=",
  "XGJzaHVrbGFcYg==",
  "XGJhbmtpdFxi",
  "XGJndXB0YVxi",
  "YnVpbHQgYnk=",
];

const DEVANAGARI_PATTERNS = [
  "\u092C\u093E\u0907\u091F",
  "\u092C\u094D\u0930\u0947\u0928",
  "\u0913\u0906\u0908\u090F\u0938\u091F\u0940",
  "\u0905\u092D\u093F\u0928\u0935",
  "\u0936\u0941\u0915\u094D\u0932",
  "\u0905\u0902\u0915\u093F\u0924",
  "\u0917\u0941\u092A\u094D\u0924",
  "\u0928\u093F\u0930\u094D\u092E\u093E\u0923\\s*\u091F\u0940\u092E",
];

const decoded = ENCODED_PATTERNS.map((b) =>
  Buffer.from(b, "base64").toString("utf8")
);
const regex = new RegExp([...decoded, ...DEVANAGARI_PATTERNS].join("|"), "iu");

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (EXCLUDE_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, out);
    } else if (!BINARY_EXT.has(path.extname(entry.name).toLowerCase())) {
      out.push(full);
    }
  }
  return out;
}

const files = walk(ROOT);
const hits = [];

for (const file of files) {
  const content = fs.readFileSync(file, "utf8");
  const lines = content.split(/\r?\n/);
  lines.forEach((line, idx) => {
    if (regex.test(line)) {
      hits.push(`${path.relative(ROOT, file)}:${idx + 1}: ${line.trim()}`);
    }
  });
}

if (hits.length > 0) {
  console.error("IDENTITY CHECK FAILED:\n" + hits.join("\n"));
  process.exit(1);
}

console.log(`IDENTITY CHECK PASSED: ${files.length} files clean.`);
