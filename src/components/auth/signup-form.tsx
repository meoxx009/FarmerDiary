"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Check } from "lucide-react";
import { useForm, useWatch } from "react-hook-form";
import { useI18n } from "@/i18n/i18n-context";
import {
  enableGuestDemoCookie,
  isGoogleAuthEnabled,
  isGuestAllowed,
  isSupabaseConfiguredClient,
  setDemoSession,
  setOnboardingCookie,
} from "@/lib/auth/demo-session";
import { sanitizeRedirect } from "@/lib/auth/redirect";
import {
  POLICY_VERSION,
  signupSchema,
  type SignupInput,
} from "@/lib/auth/schemas";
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
  PasswordStrengthMeter,
  SuccessCheckmark,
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

export function SignupForm() {
  const router = useRouter();
  const { t } = useI18n();
  const a = t.auth;
  const auth = useAuthSession();
  const onboardingCompleted = useAppStore((s) => s.onboardingCompleted);
  const setDemoMode = useAppStore((s) => s.setDemoMode);

  const [serverError, setServerError] = React.useState<string | null>(null);
  const [showLoginHintLink, setShowLoginHintLink] = React.useState(false);
  const [googleLoading, setGoogleLoading] = React.useState(false);
  const [confirmEmailPending, setConfirmEmailPending] = React.useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = React.useState(0);
  const [resending, setResending] = React.useState(false);
  const [resendNotice, setResendNotice] = React.useState(false);

  const showGoogle = isGoogleAuthEnabled();
  const allowGuest = isGuestAllowed();

  // 30s resend cooldown countdown
  React.useEffect(() => {
    if (resendCooldown <= 0) return;
    const id = window.setInterval(() => {
      setResendCooldown((c) => Math.max(0, c - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [resendCooldown]);

  const {
    register,
    control,
    handleSubmit,
    setFocus,
    formState: { errors, isSubmitting, isSubmitSuccessful },
  } = useForm<SignupInput>({
    resolver: zodResolver(signupSchema),
    defaultValues: {
      fullName: "",
      email: "",
      password: "",
      consent: false,
    },
  });

  // Redirect already signed-in user away from /signup (skip during/after active submit)
  React.useEffect(() => {
    if (
      !isSubmitting &&
      !isSubmitSuccessful &&
      auth.status === "authenticated" &&
      !confirmEmailPending
    ) {
      const nextParam = getUrlSearchParams().get("next");
      router.replace(sanitizeRedirect(nextParam, "/home"));
    }
  }, [auth.status, isSubmitting, isSubmitSuccessful, confirmEmailPending, router]);

  const watchedPassword = useWatch({ control, name: "password" }) ?? "";

  React.useEffect(() => {
    const firstField = (Object.keys(errors) as Array<keyof SignupInput>)[0];
    if (firstField) {
      setFocus(firstField);
    }
  }, [errors, setFocus]);

  const onSubmit = async (values: SignupInput) => {
    setServerError(null);
    setShowLoginHintLink(false);
    const consentAt = new Date().toISOString();
    const nextParam = getUrlSearchParams().get("next");
    const destination = sanitizeRedirect(nextParam, "/home");

    if (!isSupabaseConfiguredClient()) {
      setDemoSession({
        fullName: values.fullName,
        email: values.email,
        password: values.password,
        consentAt,
        policyVersion: POLICY_VERSION,
      });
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
      const { data, error } = await supabase.auth.signUp({
        email: values.email.trim(),
        password: values.password,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(destination)}`,
          data: {
            full_name: values.fullName.trim(),
            dpdp_consent_at: consentAt,
            policy_version: POLICY_VERSION,
          },
        },
      });

      if (error) {
        const mapped = mapSupabaseAuthError(error, a.errors, "signup");
        setServerError(mapped);
        if (mapped === a.errors.emailAlreadyUsed) {
          setShowLoginHintLink(true);
        }
        return;
      }

      if (
        Array.isArray(data.user?.identities) &&
        data.user.identities.length === 0
      ) {
        setServerError(a.errors.emailAlreadyUsed);
        setShowLoginHintLink(true);
        return;
      }

      if (!data.session) {
        setConfirmEmailPending(values.email.trim());
        setResendCooldown(30);
        return;
      }

      const saveConsentOnce = async (): Promise<boolean> => {
        try {
          const res = await fetch("/api/auth/consent", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              consent: true,
              fullName: values.fullName.trim(),
            }),
          });
          return res.ok;
        } catch {
          return false;
        }
      };

      let consentSaved = await saveConsentOnce();
      if (!consentSaved) {
        consentSaved = await saveConsentOnce();
      }
      if (!consentSaved) {
        router.replace(`/auth/consent?next=${encodeURIComponent(destination)}`);
        router.refresh();
        return;
      }

      setOnboardingCookie(onboardingCompleted);
      router.push(destination);
      router.refresh();
    } catch {
      setServerError(a.errors.networkError);
    }
  };

  const handleResend = async () => {
    if (!confirmEmailPending || resendCooldown > 0 || resending) return;
    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setResendNotice(false);
      setServerError(a.resendGenericError);
      return;
    }
    setResending(true);
    setResendNotice(false);
    setServerError(null);
    try {
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: confirmEmailPending,
      });
      if (error) {
        const authErr = error as { status?: number; code?: string; message?: string };
        const status = authErr.status ?? 0;
        const code = (authErr.code ?? "").toLowerCase();
        const msg = (authErr.message ?? "").toLowerCase();
        if (
          status === 429 ||
          code === "over_email_send_rate_limit" ||
          msg.includes("over_email_send_rate_limit")
        ) {
          setServerError(a.resendRateLimited);
        } else {
          setServerError(a.resendGenericError);
        }
        return;
      }
      setResendCooldown(30);
      setResendNotice(true);
    } catch {
      setResendNotice(false);
      setServerError(a.resendGenericError);
    } finally {
      setResending(false);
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

  if (confirmEmailPending) {
    return (
      <AuthShell title={a.checkEmailTitle} subtitle={a.checkEmailDesc}>
        <div className="flex flex-col items-center gap-4 py-2 text-center">
          <SuccessCheckmark />
          <div className="flex flex-col items-center gap-1.5">
            <p className="rounded-full border border-ink/15 bg-white px-4 py-1.5 text-sm font-semibold text-ink">
              {confirmEmailPending}
            </p>
            <p
              data-testid="auth-spam-hint"
              className="text-xs font-medium text-ink-muted"
            >
              {a.checkEmailSpamHint}
            </p>
          </div>

          <AuthErrorBanner message={serverError} className="w-full text-left" />

          {resendNotice && (
            <p className="flex items-center gap-1.5 text-xs font-semibold text-ink">
              <Check className="h-3.5 w-3.5 text-ink" strokeWidth={2} />
              <span>{a.resendSent}</span>
            </p>
          )}

          <Button
            type="button"
            variant="secondary"
            showDot={false}
            loading={resending}
            disabled={resendCooldown > 0 || resending}
            onClick={handleResend}
            data-testid="auth-resend-btn"
            className="w-full"
          >
            {resendCooldown > 0
              ? a.resendCooldown.replace("{sec}", String(resendCooldown))
              : a.resendBtn}
          </Button>

          <Link
            href={`/login${nextQuery}`}
            className="inline-flex min-h-[44px] items-center text-sm font-semibold text-ink underline decoration-ink/35 underline-offset-4 hover:decoration-ink"
          >
            {a.loginLink}
          </Link>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell title={a.signupTitle} subtitle={a.signupSubtitle}>
      <AuthErrorBanner
        message={serverError}
        action={
          showLoginHintLink ? (
            <Link
              href={`/login${nextQuery}`}
              data-testid="auth-existing-login-link"
              className="w-fit text-xs font-semibold text-ink underline decoration-ink/40 underline-offset-4 hover:decoration-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
            >
              {a.loginLink}
            </Link>
          ) : undefined
        }
      />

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
          <Label htmlFor="signup-name">{a.fullNameLabel}</Label>
          <Input
            id="signup-name"
            type="text"
            autoComplete="name"
            placeholder={a.fullNamePlaceholder}
            aria-invalid={errors.fullName ? "true" : undefined}
            aria-describedby={errors.fullName ? "signup-name-error" : undefined}
            {...register("fullName")}
          />
          <AuthInlineError
            id="signup-name-error"
            message={mapValidationMessage(errors.fullName?.message, a.validation)}
          />
        </div>

        <div>
          <Label htmlFor="signup-email">{a.emailLabel}</Label>
          <Input
            id="signup-email"
            type="email"
            autoComplete="email"
            placeholder={a.emailPlaceholder}
            aria-invalid={errors.email ? "true" : undefined}
            aria-describedby={errors.email ? "signup-email-error" : undefined}
            {...register("email")}
          />
          <AuthInlineError
            id="signup-email-error"
            message={mapValidationMessage(errors.email?.message, a.validation)}
          />
        </div>

        <div>
          <PasswordField
            id="signup-password"
            label={a.passwordLabel}
            autoComplete="new-password"
            placeholder={a.passwordPlaceholder}
            showLabel={a.showPasswordAria}
            hideLabel={a.hidePasswordAria}
            errorMessage={mapValidationMessage(
              errors.password?.message,
              a.validation
            )}
            {...register("password")}
          />
          <PasswordStrengthMeter password={watchedPassword} labels={a} />
        </div>

        <div>
          <label
            htmlFor="signup-consent"
            className="flex min-h-[44px] cursor-pointer items-start gap-3 rounded-[18px] border border-ink/15 bg-white/80 p-3 text-xs leading-relaxed text-ink-muted"
          >
            <input
              id="signup-consent"
              type="checkbox"
              aria-invalid={errors.consent ? "true" : undefined}
              aria-describedby={errors.consent ? "signup-consent-error" : undefined}
              className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer accent-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
              {...register("consent")}
            />
            <span>
              {a.consentBeforeTerms}{" "}
              <Link
                href="/terms"
                className="font-semibold text-ink underline decoration-ink/40 underline-offset-2"
              >
                {a.consentTermsLink}
              </Link>{" "}
              {a.consentBetween}{" "}
              <Link
                href="/privacy"
                className="font-semibold text-ink underline decoration-ink/40 underline-offset-2"
              >
                {a.consentPrivacyLink}
              </Link>{" "}
              {a.consentAfterPrivacy}
            </span>
          </label>
          <AuthInlineError
            id="signup-consent-error"
            message={mapValidationMessage(errors.consent?.message, a.validation)}
          />
        </div>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          loading={isSubmitting}
          disabled={isSubmitting || googleLoading}
          data-testid="auth-signup-submit"
          className="mt-1 w-full"
        >
          {a.signupBtn}
        </Button>
      </form>

      <div className="flex flex-col items-center gap-2 border-t border-ink/12 pt-4 text-center text-sm">
        <p className="text-ink-muted">
          {a.hasAccountPrompt}{" "}
          <Link
            href={`/login${nextQuery}`}
            data-testid="auth-to-login"
            className="font-semibold text-ink underline decoration-ink/40 underline-offset-4 hover:decoration-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
          >
            {a.loginLink}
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
