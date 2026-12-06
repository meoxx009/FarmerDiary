"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useI18n } from "@/i18n/i18n-context";
import { setOnboardingCookie } from "@/lib/auth/demo-session";
import { sanitizeRedirect } from "@/lib/auth/redirect";
import { useAuthSession } from "@/lib/auth/use-auth-session";
import { useAppStore } from "@/stores/app-store";
import { Button } from "@/components/ui";
import { AuthErrorBanner, AuthInlineError } from "./auth-fields";
import { AuthShell } from "./auth-shell";

function getSafeNextParam(): string {
  if (typeof window === "undefined") return "/home";
  const nextRaw = new URLSearchParams(window.location.search).get("next");
  return sanitizeRedirect(nextRaw, "/home");
}

export function ConsentForm() {
  const router = useRouter();
  const { t } = useI18n();
  const a = t.auth;
  const auth = useAuthSession();
  const onboardingCompleted = useAppStore((s) => s.onboardingCompleted);

  const [checked, setChecked] = React.useState(false);
  const [validationError, setValidationError] = React.useState<string | null>(null);
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (auth.status === "anonymous" || auth.status === "guest") {
      router.replace("/login");
    }
  }, [auth.status, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);

    if (!checked) {
      setValidationError(a.validation.consentRequired);
      return;
    }

    setValidationError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/consent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ consent: true }),
      });

      if (!res.ok) {
        if (res.status === 401) {
          router.replace("/login");
          return;
        }
        setServerError(a.errors.generic);
        return;
      }

      setOnboardingCookie(onboardingCompleted);
      const nextDest = getSafeNextParam();
      router.replace(nextDest);
      router.refresh();
    } catch {
      setServerError(a.errors.networkError);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell title={a.consentTitle} subtitle={a.consentSubtitle}>
      <AuthErrorBanner message={serverError} />

      <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div>
          <label
            htmlFor="oauth-consent"
            className="flex min-h-[44px] cursor-pointer items-start gap-3 rounded-[18px] border border-ink/15 bg-white/80 p-3 text-xs leading-relaxed text-ink-muted"
          >
            <input
              id="oauth-consent"
              data-testid="oauth-consent-checkbox"
              type="checkbox"
              checked={checked}
              onChange={(ev) => {
                setChecked(ev.target.checked);
                if (ev.target.checked) setValidationError(null);
              }}
              aria-invalid={validationError ? "true" : undefined}
              aria-describedby={validationError ? "oauth-consent-error" : undefined}
              className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer accent-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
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
          <AuthInlineError id="oauth-consent-error" message={validationError ?? undefined} />
        </div>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          loading={submitting}
          disabled={submitting || !checked}
          data-testid="oauth-consent-submit"
          className="w-full"
        >
          {a.consentContinueBtn}
        </Button>
      </form>
    </AuthShell>
  );
}
