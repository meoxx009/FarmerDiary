import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const ENV_EXAMPLE_PATH = path.join(ROOT, ".env.example");
const ENV_LOCAL_PATH = path.join(ROOT, ".env.local");

function parseEnvFile(filePath, includeEmptyNames = false) {
  const entries = new Map();
  if (!fs.existsSync(filePath)) return entries;
  let raw = fs.readFileSync(filePath, "utf8");
  if (raw.charCodeAt(0) === 0xfeff) raw = raw.slice(1);

  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const clean = trimmed.startsWith("export ") ? trimmed.slice(7).trim() : trimmed;
    const eq = clean.indexOf("=");
    if (eq <= 0) continue;
    const name = clean.slice(0, eq).trim();
    let val = clean.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"') && val.length >= 2) ||
      (val.startsWith("'") && val.endsWith("'") && val.length >= 2)
    ) {
      val = val.slice(1, -1);
    }
    if (includeEmptyNames || val.length > 0) {
      entries.set(name, val);
    }
  }
  return entries;
}

function isExcludedName(name) {
  return (
    name.startsWith("AGMARKNET_") ||
    name === "WDRA_CSV_PATH" ||
    name.startsWith("CHAT_TEST_")
  );
}

function runVercel(args, input) {
  if (process.platform === "win32") {
    return spawnSync("cmd.exe", ["/d", "/s", "/c", "vercel.cmd", ...args], {
      input,
      encoding: "utf8",
      stdio: [input === undefined ? "ignore" : "pipe", "pipe", "pipe"],
    });
  }
  return spawnSync("vercel", args, {
    input,
    encoding: "utf8",
    stdio: [input === undefined ? "ignore" : "pipe", "pipe", "pipe"],
  });
}

function getExistingVercelEnvNames(target = "production") {
  const res = runVercel(["env", "ls", target]);
  if (res.status !== 0) {
    throw new Error(`vercel env ls failed with status ${res.status ?? 1}`);
  }
  const names = new Set();
  for (const line of (res.stdout || "").split(/\r?\n/)) {
    const m = /^\s*([A-Z][A-Z0-9_]{2,})\s+/.exec(line);
    if (m) names.add(m[1]);
  }
  return names;
}

function main() {
  if (!fs.existsSync(ENV_EXAMPLE_PATH)) {
    console.error("Missing .env.example");
    process.exit(1);
  }
  if (!fs.existsSync(ENV_LOCAL_PATH)) {
    console.error("Missing .env.local (nothing to sync)");
    process.exit(1);
  }

  const exampleNames = Array.from(parseEnvFile(ENV_EXAMPLE_PATH, true).keys()).filter(
    (name) => !isExcludedName(name)
  );
  const localValues = parseEnvFile(ENV_LOCAL_PATH, false);
  const forceUpdate = process.argv.includes("--force");

  let existingRemote = new Set();
  try {
    existingRemote = getExistingVercelEnvNames("production");
  } catch {
    console.error("Could not list existing Vercel production env vars.");
    process.exit(1);
  }

  let failCount = 0;
  for (const name of exampleNames) {
    const value = localValues.get(name);
    if (!value) {
      console.log(`${name}: SKIP (empty in .env.local)`);
      continue;
    }
    if (existingRemote.has(name) && !forceUpdate) {
      console.log(`${name}: SKIP (already set on Vercel)`);
      continue;
    }

    const args = forceUpdate && existingRemote.has(name)
      ? ["env", "add", name, "production", "--force"]
      : ["env", "add", name, "production"];
    const res = runVercel(args, value);
    if (res.status === 0) {
      console.log(`${name}: OK`);
    } else {
      failCount += 1;
      console.log(`${name}: FAIL (exit ${res.status ?? 1})`);
    }
  }

  if (failCount > 0) {
    process.exit(1);
  }
}

main();
