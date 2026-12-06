"use client";

import * as React from "react";
import {
  clearLocalAuthCookiesAndDemo,
  getDemoSession,
  GUEST_MODE_COOKIE,
  isSupabaseConfiguredClient,
  subscribeDemoAuthChange,
} from "./demo-session";
import {
  extractSafeProfileName,
  resolveAuthProviderKind,
  type AuthProviderKind,
} from "./profile-helpers";
import { createSupabaseBrowserClient } from "./supabase-browser";

export interface AuthUserSummary {
  id: string;
  fullName: string;
  email: string;
  provider: AuthProviderKind;
}

export type AuthStatus = "loading" | "authenticated" | "guest" | "anonymous";

export interface UseAuthSessionResult {
  status: AuthStatus;
  user: AuthUserSummary | null;
  isSupabaseMode: boolean;
  isDemoAuth: boolean;
  signOut: () => Promise<{ localOnlyFallback: boolean }>;
}

const emptySubscribe = () => () => {};

function hasGuestCookie(): boolean {
  if (typeof document === "undefined") return false;
  return document.cookie.split(";").some((c) => c.trim().startsWith(`${GUEST_MODE_COOKIE}=1`));
}

export function useAuthSession(): UseAuthSessionResult {
  const isSupabaseMode = isSupabaseConfiguredClient();

  const demoSnapshot = React.useSyncExternalStore(
    subscribeDemoAuthChange,
    () => {
      const s = getDemoSession();
      if (s) return `auth:${s.id}|${s.fullName}|${s.email}`;
      return hasGuestCookie() ? "guest" : "anon";
    },
    () => "ssr"
  );

  const mounted = React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const [sbState, setSbState] = React.useState<{
    loading: boolean;
    user: AuthUserSummary | null;
  }>({
    loading: isSupabaseMode,
    user: null,
  });

  React.useEffect(() => {
    if (!isSupabaseMode) return;
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;

    let active = true;
    void supabase.auth
      .getUser()
      .then(({ data }) => {
        if (!active) return;
        const u = data.user;
        if (u) {
          const metaName = extractSafeProfileName(
            u.user_metadata as Record<string, unknown> | undefined
          );
          setSbState({
            loading: false,
            user: {
              id: u.id,
              fullName: metaName || (u.email ? u.email.split("@")[0] : ""),
              email: u.email ?? "",
              provider: resolveAuthProviderKind(u),
            },
          });
        } else {
          setSbState({ loading: false, user: null });
        }
      })
      .catch(() => {
        if (active) setSbState({ loading: false, user: null });
      });

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === "SIGNED_OUT") {
        clearLocalAuthCookiesAndDemo();
        setSbState({ loading: false, user: null });
        return;
      }
      const u = session?.user;
      if (u) {
        const metaName = extractSafeProfileName(
          u.user_metadata as Record<string, unknown> | undefined
        );
        setSbState({
          loading: false,
          user: {
            id: u.id,
            fullName: metaName || (u.email ? u.email.split("@")[0] : ""),
            email: u.email ?? "",
            provider: resolveAuthProviderKind(u),
          },
        });
      } else {
        setSbState({ loading: false, user: null });
      }
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [isSupabaseMode]);

  const signOut = React.useCallback(async (): Promise<{
    localOnlyFallback: boolean;
  }> => {
    let localOnlyFallback = false;
    if (isSupabaseMode && sbState.user) {
      const supabase = createSupabaseBrowserClient();
      if (supabase) {
        try {
          const { error } = await supabase.auth.signOut();
          if (error) {
            const msg = (error.message ?? "").toLowerCase();
            const status = (error as { status?: number }).status ?? 0;
            const isNetwork =
              status === 0 ||
              error.name === "AuthRetryableFetchError" ||
              msg.includes("fetch") ||
              msg.includes("network");
            if (isNetwork) {
              localOnlyFallback = true;
            }
          }
        } catch {
          localOnlyFallback = true;
        }
      }
    }
    setSbState({ loading: false, user: null });
    clearLocalAuthCookiesAndDemo();
    if (typeof window !== "undefined") {
      try {
        window.sessionStorage.clear();
      } catch {
        // Ignore storage restrictions
      }
    }
    return { localOnlyFallback };
  }, [isSupabaseMode, sbState.user]);

  if (isSupabaseMode) {
    if (sbState.loading) {
      return {
        status: "loading",
        user: null,
        isSupabaseMode: true,
        isDemoAuth: false,
        signOut,
      };
    }
    if (sbState.user) {
      return {
        status: "authenticated",
        user: sbState.user,
        isSupabaseMode: true,
        isDemoAuth: false,
        signOut,
      };
    }
    return {
      status: mounted && demoSnapshot === "guest" ? "guest" : "anonymous",
      user: null,
      isSupabaseMode: true,
      isDemoAuth: false,
      signOut,
    };
  }

  if (!mounted || demoSnapshot === "ssr") {
    return {
      status: "loading",
      user: null,
      isSupabaseMode: false,
      isDemoAuth: true,
      signOut,
    };
  }

  if (demoSnapshot.startsWith("auth:")) {
    const [, fullName = "", email = ""] = demoSnapshot.slice(5).split("|");
    const id = demoSnapshot.slice(5).split("|")[0] || "demo-user";
    return {
      status: "authenticated",
      user: { id, fullName, email, provider: "email" },
      isSupabaseMode: false,
      isDemoAuth: true,
      signOut,
    };
  }

  return {
    status: demoSnapshot === "guest" ? "guest" : "anonymous",
    user: null,
    isSupabaseMode: false,
    isDemoAuth: true,
    signOut,
  };
}
