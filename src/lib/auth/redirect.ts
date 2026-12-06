const AUTH_LOOP_PREFIXES = ["/login", "/signup", "/auth/callback", "/auth/consent"];

/**
 * Sanitises a `?next=` redirect path so only safe same-origin relative routes
 * are permitted (prevents open redirects like `https://evil.com`, `//evil.com`,
 * `/\evil.com`, encoded slashes, or control characters).
 */
export function sanitizeRedirect(
  raw: string | null | undefined,
  fallback = "/home"
): string {
  if (typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return fallback;

  // Reject control characters, backslashes, protocol schemes, or double leading slashes
  if (
    /[\u0000-\u001F\u007F]/.test(trimmed) ||
    trimmed.includes("\\") ||
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//")
  ) {
    return fallback;
  }

  // Reject encoded slash/backslash tricks before URL parsing
  let decoded = trimmed;
  try {
    decoded = decodeURIComponent(trimmed);
  } catch {
    return fallback;
  }
  if (
    decoded.startsWith("//") ||
    decoded.includes("\\") ||
    /^[a-zA-Z][a-zA-Z0-9+.-]*:/i.test(decoded)
  ) {
    return fallback;
  }

  try {
    const parsed = new URL(trimmed, "https://farmerdiary.local");
    if (parsed.origin !== "https://farmerdiary.local") {
      return fallback;
    }
    const cleanPath = `${parsed.pathname}${parsed.search}${parsed.hash}`;
    if (!cleanPath.startsWith("/") || cleanPath.startsWith("//")) {
      return fallback;
    }
    if (
      AUTH_LOOP_PREFIXES.some(
        (prefix) =>
          parsed.pathname === prefix || parsed.pathname.startsWith(`${prefix}/`)
      )
    ) {
      return fallback;
    }
    return cleanPath;
  } catch {
    return fallback;
  }
}

export function resolvePostAuthDestination({
  nextParam,
  onboardingCompleted,
}: {
  nextParam: string | null | undefined;
  onboardingCompleted: boolean;
}): string {
  const defaultTarget = onboardingCompleted ? "/home" : "/start";
  return sanitizeRedirect(nextParam, defaultTarget);
}

/**
 * Resolves destination immediately after account creation.
 * First-time users always pass through `/start` onboarding first, while
 * carrying any valid requested deep-link (`?next=/planner`) through `/start?next=...`.
 */
export function resolvePostSignupDestination({
  nextParam,
  onboardingCompleted,
}: {
  nextParam: string | null | undefined;
  onboardingCompleted: boolean;
}): string {
  const safeNext = sanitizeRedirect(nextParam, "");
  if (onboardingCompleted) {
    return safeNext || "/home";
  }
  if (safeNext && safeNext !== "/start" && !safeNext.startsWith("/start?")) {
    return `/start?next=${encodeURIComponent(safeNext)}`;
  }
  return "/start";
}
