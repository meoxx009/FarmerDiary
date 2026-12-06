import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

const TIMEOUT_MS = 10_000;

const sbUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim();
const anonKey = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "").trim();
const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim();

function redact(text) {
  let out = String(text ?? "");
  for (const s of [anonKey, serviceKey]) {
    if (s) out = out.split(s).join("***");
  }
  return out;
}

function decodeJwtRoleOnly(token) {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const padded = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const json = JSON.parse(Buffer.from(padded, "base64").toString("utf8"));
    return typeof json?.role === "string" ? json.role : null;
  } catch {
    return null;
  }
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

async function fetchWithTimeout(url, headers) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { headers, signal: controller.signal });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
    return { ok: res.ok, status: res.status, json };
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

async function main() {
  console.log("=== STEP 2: SUPABASE VERIFY ===");

  // 1) URL validation
  let urlOk = false;
  try {
    const parsed = new URL(sbUrl);
    urlOk =
      parsed.protocol === "https:" &&
      (parsed.hostname.endsWith(".supabase.co") ||
        (parsed.hostname.includes(".") && !parsed.hostname.includes("localhost")));
  } catch {
    urlOk = false;
  }
  console.log(
    `- URL: ${sbUrl ? "set" : "missing"} (length=${sbUrl.length}) -> ${urlOk ? "ok" : "not ok"}`
  );

  // 2) Anon key check
  let anonOk = false;
  if (!anonKey) {
    console.log("- Anon key: missing (length=0) -> FAIL");
  } else {
    const isNewFormat = anonKey.startsWith("sb_publishable_");
    const jwtRole = decodeJwtRoleOnly(anonKey);
    const formatNote = isNewFormat
      ? "new-format key"
      : jwtRole
        ? `JWT role=${jwtRole}`
        : "unrecognized key format";

    if (urlOk && (isNewFormat || jwtRole === "anon")) {
      const res = await fetchWithTimeout(`${sbUrl}/auth/v1/settings`, {
        apikey: anonKey,
      });
      const emailEnabled = Boolean(res.json?.external?.email);
      const signupEnabled = res.json ? !res.json.disable_signup && emailEnabled : false;
      anonOk = res.ok;
      console.log(
        `- Anon key: set (length=${anonKey.length}, ${formatNote}), GET /auth/v1/settings -> HTTP ${res.status}, email_signup_enabled=${signupEnabled}`
      );
    } else {
      console.log(
        `- Anon key: set (length=${anonKey.length}, ${formatNote}) -> FAIL (expected role=anon or valid URL)`
      );
    }
  }

  // 3) Service key check
  let serviceOk = false;
  if (!serviceKey) {
    console.log("- Service key: missing (length=0) -> FAIL");
  } else {
    const differsFromAnon = serviceKey !== anonKey;
    const isNewSecret = serviceKey.startsWith("sb_secret_");
    const jwtRole = decodeJwtRoleOnly(serviceKey);
    const roleValid = isNewSecret || jwtRole === "service_role";
    const formatNote = isNewSecret
      ? "new-format key"
      : jwtRole
        ? `JWT role=${jwtRole}`
        : "unrecognized key format";

    if (urlOk && differsFromAnon && roleValid) {
      const res = await fetchWithTimeout(`${sbUrl}/rest/v1/`, {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
      });
      serviceOk = res.ok;
      console.log(
        `- Service key: set (length=${serviceKey.length}, differs_from_anon=${differsFromAnon}, ${formatNote}), GET /rest/v1/ -> HTTP ${res.status}`
      );
    } else {
      console.log(
        `- Service key: set (length=${serviceKey.length}, differs_from_anon=${differsFromAnon}, ${formatNote}) -> FAIL`
      );
    }
  }

  // 4) Source exposure scan for SUPABASE_SERVICE_ROLE_KEY name
  const allSrcFiles = walkFiles(path.join(process.cwd(), "src"));
  const hitsInComponents = [];
  const hitsInUseClient = [];
  const hitsInAppNonApi = [];

  for (const f of allSrcFiles) {
    const rel = path.relative(process.cwd(), f).replaceAll("\\", "/");
    const content = readFileSync(f, "utf8");
    if (!content.includes("SUPABASE_SERVICE_ROLE_KEY")) continue;

    if (rel.startsWith("src/components/")) hitsInComponents.push(rel);
    if (/^\s*["']use client["']/m.test(content)) hitsInUseClient.push(rel);
    if (rel.startsWith("src/app/") && !rel.startsWith("src/app/api/")) {
      hitsInAppNonApi.push(rel);
    }
  }

  const exposureClean =
    hitsInComponents.length === 0 &&
    hitsInUseClient.length === 0 &&
    hitsInAppNonApi.length === 0;

  console.log(
    `- Service key exposure check: components=${hitsInComponents.length}, use_client=${hitsInUseClient.length}, app_pages=${hitsInAppNonApi.length} -> ${exposureClean ? "PASS" : "FAIL"}`
  );

  if (!urlOk || !anonOk || !serviceOk || !exposureClean) {
    process.exitCode = 1;
  }
}

main();
