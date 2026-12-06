/**
 * Server-side typed environment readers for FarmerDiary.
 * Throws descriptive errors naming missing variables; never exposes server secrets to the client.
 */

function assertServerContext(fnName: string): void {
  if (typeof window !== "undefined") {
    throw new Error(`${fnName} must only be called on the server.`);
  }
}

function requireEnvVar(name: string): string {
  const val = process.env[name]?.trim();
  if (!val) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return val;
}

export function getSupabasePublicEnv(): {
  url: string;
  anonKey: string;
  allowGuest: boolean;
} {
  assertServerContext("getSupabasePublicEnv");
  return {
    url: requireEnvVar("NEXT_PUBLIC_SUPABASE_URL"),
    anonKey: requireEnvVar("NEXT_PUBLIC_SUPABASE_ANON_KEY"),
    allowGuest: (process.env.NEXT_PUBLIC_ALLOW_GUEST ?? "true").trim() === "true",
  };
}

export function getSupabaseAdminEnv(): {
  url: string;
  serviceRoleKey: string;
} {
  assertServerContext("getSupabaseAdminEnv");
  return {
    url: requireEnvVar("NEXT_PUBLIC_SUPABASE_URL"),
    serviceRoleKey: requireEnvVar("SUPABASE_SERVICE_ROLE_KEY"),
  };
}

export function getDataGovEnv(): {
  apiKey: string;
  resourceId: string;
} {
  assertServerContext("getDataGovEnv");
  const apiKey =
    process.env.DATA_GOV_API_KEY?.trim() ||
    process.env.DATA_GOV_IN_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "Missing required environment variable: DATA_GOV_API_KEY (or DATA_GOV_IN_API_KEY)"
    );
  }
  return {
    apiKey,
    resourceId: requireEnvVar("DATA_GOV_RESOURCE_ID"),
  };
}

export function getGeminiEnv(): {
  apiKey: string;
  model: string | null;
  fallbackModel: string | null;
} {
  assertServerContext("getGeminiEnv");
  return {
    apiKey: requireEnvVar("GEMINI_API_KEY"),
    model: process.env.GEMINI_MODEL?.trim() || null,
    fallbackModel: process.env.GEMINI_FALLBACK_MODEL?.trim() || null,
  };
}

export function getCronEnv(): { secret: string } {
  assertServerContext("getCronEnv");
  return {
    secret: requireEnvVar("CRON_SECRET"),
  };
}

export function getResendEnv(): { apiKey: string } {
  assertServerContext("getResendEnv");
  return {
    apiKey: requireEnvVar("RESEND_API_KEY"),
  };
}
