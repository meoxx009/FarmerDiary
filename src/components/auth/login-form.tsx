"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useI18n } from "@/i18n/i18n-context";
import {
  attemptDemoLogin,
  enableGuestDemoCookie,
  isGoogleAuthEnabled,
  isGuestAllowed,
  isSupabaseConfiguredClient,
  setOnboardingCookie,
} from "@/lib/auth/demo-session";
import {
  sanitizeRedirect,
} from "@/lib/auth/redirect";
import { loginSchema, type LoginInput } from "@/lib/auth/schemas";
import { createSupabaseBrowserClient } from "@/lib/auth/supabase-browser";
import { useAuthSession } from "@/lib/auth/use-auth-session";
import { useAppStore } from "@/stores/app-store";
import { Button, Input, Label } from "@/components/ui";
import {
  AuthErrorBanner,
  AuthInlineError,
  GoogleAuthButton,
  mapSupabaseAuthError,
  mapValidationMessage,
  PasswordField,
} from "./auth-fields";
import { AuthShell } from "./auth-shell";

const emptySubscribe = () => () => {};

function getUrlSearchParams(): URLSearchParams {
  if (typeof window === "undefined") return new URLSearchParams();
  return new URLSearchParams(window.location.search);
}

function readNextQuery(): string {
  const n = getUrlSearchParams().get("next");
  return n ? `?next=${encodeURIComponent(n)}` : "";
}

function readCallbackError(): string | null {
  const err = getUrlSearchParams().get("error");
  if (err === "google_cancelled" || err === "callback") {
    return err;
  }
  return null;
}

export function LoginForm() {
  const router = useRouter();
  const { t } = useI18n();
  const a = t.auth;
  const auth = useAuthSession();
  const onboardingCompleted = useAppStore((s) => s.onboardingCompleted);
  const setDemoMode = useAppStore((s) => s.setDemoMode);

  const [serverError, setServerError] = React.useState<string | null>(null);
  const [googleLoading, setGoogleLoading] = React.useState(false);

  const showGoogle = isGoogleAuthEnabled();
  const allowGuest = isGuestAllowed();

  // Check callback error safely across SSR hydration
  const callbackErrorCode = React.useSyncExternalStore(
    emptySubscribe,
    readCallbackError,
    () => null
  );
  const displayedError =
    serverError ??
    (callbackErrorCode === "google_cancelled"
      ? a.errors.googleCancelled
      : callbackErrorCode === "callback"
        ? a.errors.callbackFailed
        : null);

  const {
    register,
    handleSubmit,
    setFocus,
    formState: { errors, isSubmitting, isSubmitSuccessful },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  // Redirect already signed-in user away from /login (skip during/after active submit)
  React.useEffect(() => {
    if (
      !isSubmitting &&
      !isSubmitSuccessful &&
      auth.status === "authenticated"
    ) {
      const nextParam = getUrlSearchParams().get("next");
      router.replace(sanitizeRedirect(nextParam, "/home"));
    }
  }, [auth.status, isSubmitting, isSubmitSuccessful, router]);

  React.useEffect(() => {
    const firstField = (Object.keys(errors) as Array<keyof LoginInput>)[0];
    if (firstField) {
      setFocus(firstField);
    }
  }, [errors, setFocus]);

  const onSubmit = async (values: LoginInput) => {
    setServerError(null);
    const nextParam = getUrlSearchParams().get("next");
    const destination = sanitizeRedirect(nextParam, "/home");

    if (!isSupabaseConfiguredClient()) {
      const demoRes = attemptDemoLogin(values.email, values.password);
      if (!demoRes.ok) {
        setServerError(a.errors.invalidCredentials);
        return;
      }
      setOnboardingCookie(onboardingCompleted);
      router.push(destination);
      return;
    }

    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setServerError(a.errors.generic);
      return;
    }

    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: values.email.trim(),
        password: values.password,
      });

      if (error) {
        setServerError(mapSupabaseAuthError(error, a.errors, "login"));
        return;
      }

      setOnboardingCookie(onboardingCompleted);
      router.push(destination);
      router.refresh();
    } catch {
      setServerError(a.errors.networkError);
    }
  };

  const handleGoogleSignIn = async () => {
    setServerError(null);
    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setServerError(a.errors.googleFailed);
      return;
    }
    setGoogleLoading(true);
    try {
      const nextParam = sanitizeRedirect(getUrlSearchParams().get("next"), "/home");
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextParam)}`,
        },
      });
      if (error) {
        setServerError(mapSupabaseAuthError(error, a.errors, "google"));
        setGoogleLoading(false);
      }
    } catch {
      setServerError(a.errors.networkError);
      setGoogleLoading(false);
    }
  };

  const handleGuestMode = () => {
    enableGuestDemoCookie();
    setDemoMode(true);
    const nextParam = getUrlSearchParams().get("next");
    router.push(sanitizeRedirect(nextParam, "/home"));
  };

  const nextQuery = React.useSyncExternalStore(
    emptySubscribe,
    readNextQuery,
    () => ""
  );

  return (
    <AuthShell title={a.loginTitle} subtitle={a.loginSubtitle}>
      <AuthErrorBanner message={displayedError} />

      {showGoogle && (
        <>
          <GoogleAuthButton
            label={a.googleBtn}
            loading={googleLoading}
            disabled={isSubmitting}
            onClick={handleGoogleSignIn}
          />

          <div className="flex items-center gap-3">
            <span className="h-px flex-1 bg-ink/12" />
            <span className="text-xs font-semibold tracking-wider text-ink-muted uppercase">
              {a.dividerOr}
            </span>
            <span className="h-px flex-1 bg-ink/12" />
          </div>
        </>
      )}

      <form
        noValidate
        onSubmit={handleSubmit(onSubmit)}
        className="flex flex-col gap-4"
      >
        <div>
          <Label htmlFor="login-email">{a.emailLabel}</Label>
          <Input
            id="login-email"
            type="email"
            autoComplete="email"
            placeholder={a.emailPlaceholder}
            aria-invalid={errors.email ? "true" : undefined}
            aria-describedby={errors.email ? "login-email-error" : undefined}
            {...register("email")}
          />
          <AuthInlineError
            id="login-email-error"
            message={mapValidationMessage(errors.email?.message, a.validation)}
          />
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <Label htmlFor="login-password" className="mb-0">
              {a.passwordLabel}
            </Label>
            <Link
              href="/forgot-password"
              data-testid="auth-forgot-link"
              className="inline-flex min-h-[32px] items-center text-xs font-semibold text-ink underline decoration-ink/35 underline-offset-4 hover:decoration-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
            >
              {a.forgotLink}
            </Link>
          </div>
          <PasswordField
            id="login-password"
            label=""
            autoComplete="current-password"
            placeholder={a.passwordPlaceholder}
            showLabel={a.showPasswordAria}
            hideLabel={a.hidePasswordAria}
            errorMessage={mapValidationMessage(
              errors.password?.message,
              a.validation
            )}
            {...register("password")}
          />
        </div>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          loading={isSubmitting}
          disabled={isSubmitting || googleLoading}
          data-testid="auth-login-submit"
          className="mt-1 w-full"
        >
          {a.loginBtn}
        </Button>
      </form>

      <div className="flex flex-col items-center gap-2 border-t border-ink/12 pt-4 text-center text-sm">
        <p className="text-ink-muted">
          {a.noAccountPrompt}{" "}
          <Link
            href={`/signup${nextQuery}`}
            data-testid="auth-to-signup"
            className="font-semibold text-ink underline decoration-ink/40 underline-offset-4 hover:decoration-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
          >
            {a.signupLink}
          </Link>
        </p>

        {allowGuest && (
          <button
            type="button"
            data-testid="auth-guest-btn"
            onClick={handleGuestMode}
            className="inline-flex min-h-[40px] cursor-pointer items-center justify-center rounded-full px-3 text-xs font-semibold text-ink-muted underline decoration-ink/25 underline-offset-4 transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
          >
            {a.guestLink}
          </button>
        )}
      </div>
    </AuthShell>
  );
}
