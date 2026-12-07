import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const ENV_LOCAL = path.join(process.cwd(), ".env.local");
if (existsSync(ENV_LOCAL)) {
  const raw = readFileSync(ENV_LOCAL, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) {
      process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, "");
    }
  }
}

const apiKey = (process.env.GEMINI_API_KEY ?? "").trim();
if (!apiKey) {
  console.log("SKIPPED: key missing");
  process.exit(0);
}

const baseUrl = (
  process.argv[2] ||
  process.env.SMOKE_CHAT_URL ||
  "http://localhost:3045"
).replace(/\/+$/, "");

async function resolveCookieHeader() {
  const manualCookie = (process.env.CHAT_TEST_COOKIE ?? "").trim();
  if (manualCookie) return manualCookie;

  const sbUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim();
  const anonKey = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "").trim();
  const email = (process.env.CHAT_TEST_EMAIL ?? "").trim();
  const password = (process.env.CHAT_TEST_PASSWORD ?? "").trim();

  if (sbUrl && anonKey && email && password) {
    const authRes = await fetch(
      `${sbUrl.replace(/\/$/, "")}/auth/v1/token?grant_type=password`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: anonKey },
        body: JSON.stringify({ email, password }),
      }
    );
    if (authRes.ok) {
      const tokenJson = await authRes.json();
      const refMatch = sbUrl.match(/https?:\/\/([a-z0-9-]+)\./i);
      const ref = refMatch?.[1] || "default";
      return `sb-${ref}-auth-token=${encodeURIComponent(JSON.stringify(tokenJson))}`;
    }
  }

  return "fd-demo-auth=1; fd-demo-uid=smoke-chat-runner";
}

const SEQUENCE = [
  "hii",
  "today's wheat price",
  "kal ka mausam",
  "tomato kahan bechu",
];

async function main() {
  const cookieHeader = await resolveCookieHeader();
  const history = [];
  let allPassed = true;

  for (const message of SEQUENCE) {
    const started = Date.now();
    try {
      const res = await fetch(`${baseUrl}/api/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: cookieHeader,
        },
        body: JSON.stringify({
          message,
          history,
          locale: "en",
          stream: false,
          context: {
            state: "mp",
            district: "bhopal",
            crop: "wheat",
            demoMode: true,
          },
        }),
      });
      const latencyMs = Date.now() - started;
      if (res.status === 401) {
        console.log(`AUTH_GATED | HTTP ${res.status} | ${latencyMs}ms`);
        allPassed = false;
        continue;
      }
      const json = await res.json().catch(() => null);
      const ok = Boolean(res.ok && json?.ok && typeof json?.reply === "string" && !String(json.reply).includes("Abhi jawab nahi de paaya"));
      if (!ok) allPassed = false;
      console.log(`${ok ? "PASS" : "FAIL"} | HTTP ${res.status} | ${latencyMs}ms`);
      if (ok) {
        history.push({ role: "user", text: message }, { role: "assistant", text: json.reply });
      }
    } catch {
      const latencyMs = Date.now() - started;
      allPassed = false;
      console.log(`FAIL | NETWORK_ERROR | ${latencyMs}ms`);
    }
  }

  if (!allPassed) {
    process.exitCode = 1;
  }
}

main();
