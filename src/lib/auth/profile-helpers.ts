export type AuthProviderKind = "google" | "email";

/**
 * Extracts only the safe display name from auth user metadata
 * (never extracts or stores avatar_url, picture, or extra provider tokens).
 */
export function extractSafeProfileName(
  metadata: Record<string, unknown> | null | undefined
): string {
  if (!metadata) return "";
  const rawFull = metadata.full_name;
  if (typeof rawFull === "string" && rawFull.trim()) {
    return rawFull.trim().slice(0, 80);
  }
  const rawName = metadata.name;
  if (typeof rawName === "string" && rawName.trim()) {
    return rawName.trim().slice(0, 80);
  }
  return "";
}

export function resolveAuthProviderKind(user: {
  app_metadata?: Record<string, unknown> | null;
  identities?: ReadonlyArray<{ provider?: string }> | null;
}): AuthProviderKind {
  if (user.app_metadata?.provider === "google") {
    return "google";
  }
  if (
    !user.app_metadata?.provider &&
    Array.isArray(user.identities) &&
    user.identities[0]?.provider === "google"
  ) {
    return "google";
  }
  return "email";
}
