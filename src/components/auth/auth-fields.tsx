"use client";

import * as React from "react";
import { AlertTriangle, Eye, EyeOff } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import type { TranslationDictionary } from "@/i18n/types";
import { evaluatePasswordStrength } from "@/lib/auth/schemas";
import { cn } from "@/lib/utils";
import { Input, Label } from "@/components/ui";

export function AuthErrorBanner({
  message,
  action,
  className,
}: {
  message: string | null | undefined;
  action?: React.ReactNode;
  className?: string;
}) {
  if (!message) return null;
  return (
    <div
      role="alert"
      aria-live="polite"
      data-testid="auth-error-banner"
      className={cn(
        "flex items-start gap-2.5 rounded-[18px] border border-warn/45 bg-white/95 px-3.5 py-2.5 text-sm font-medium text-ink",
        className
      )}
    >
      <AlertTriangle
        className="mt-0.5 h-4 w-4 shrink-0 text-warn"
        strokeWidth={1.7}
        aria-hidden="true"
      />
      <div className="flex flex-col gap-1">
        <span className="text-warn">{message}</span>
        {action}
      </div>
    </div>
  );
}

export function AuthInlineError({
  id,
  message,
}: {
  id: string;
  message?: string;
}) {
  if (!message) return null;
  return (
    <p
      id={id}
      role="alert"
      aria-live="polite"
      className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-warn"
    >
      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-warn" strokeWidth={1.7} aria-hidden="true" />
      <span>{message}</span>
    </p>
  );
}

export interface PasswordFieldProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> {
  id: string;
  label: string;
  errorMessage?: string;
  showLabel: string;
  hideLabel: string;
}

export const PasswordField = React.forwardRef<HTMLInputElement, PasswordFieldProps>(
  function PasswordField(
    { id, label, errorMessage, showLabel, hideLabel, className, ...props },
    ref
  ) {
    const [visible, setVisible] = React.useState(false);
    const errorId = `${id}-error`;

    return (
      <div className="flex flex-col">
        <Label htmlFor={id}>{label}</Label>
        <div className="relative">
          <Input
            ref={ref}
            id={id}
            type={visible ? "text" : "password"}
            aria-invalid={errorMessage ? "true" : undefined}
            aria-describedby={errorMessage ? errorId : undefined}
            className={cn("pr-12", className)}
            {...props}
          />
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            aria-label={visible ? hideLabel : showLabel}
            aria-pressed={visible}
            className="absolute top-1/2 right-1 flex h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-ink-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
          >
            {visible ? (
              <EyeOff className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
            ) : (
              <Eye className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
            )}
          </button>
        </div>
        <AuthInlineError id={errorId} message={errorMessage} />
      </div>
    );
  }
);

export function PasswordStrengthMeter({
  password,
  labels,
}: {
  password: string;
  labels: TranslationDictionary["auth"];
}) {
  const { score, level } = evaluatePasswordStrength(password);

  const labelMap = {
    weak: labels.strengthWeak,
    fair: labels.strengthFair,
    good: labels.strengthGood,
    strong: labels.strengthStrong,
  } as const;

  if (!password) return null;

  return (
    <div className="mt-2 flex flex-col gap-1" aria-live="polite">
      <div className="grid grid-cols-4 gap-1.5" aria-hidden="true">
        {[1, 2, 3, 4].map((step) => {
          const active = score >= step;
          return (
            <span
              key={step}
              className={cn(
                "h-1.5 rounded-full transition-colors",
                active
                  ? step <= 1
                    ? "bg-blue-soft ring-1 ring-ink/25"
                    : "bg-blue ring-1 ring-ink/20"
                  : "bg-ink/10"
              )}
            />
          );
        })}
      </div>
      <p className="text-xs font-medium text-ink-muted">
        {labels.strengthLabel}: <span className="font-semibold text-ink">{labelMap[level]}</span>
      </p>
    </div>
  );
}

export function SuccessCheckmark({ className }: { className?: string }) {
  const prefersReduced = useReducedMotion();
  return (
    <div
      className={cn(
        "flex h-14 w-14 items-center justify-center rounded-full border border-ink/25 bg-blue-soft",
        className
      )}
    >
      <svg viewBox="0 0 36 36" className="h-8 w-8" fill="none" aria-hidden="true">
        <motion.path
          d="M9 18.5 L15.5 25 L27.5 11.5"
          stroke="#08090B"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ pathLength: prefersReduced ? 1 : 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: prefersReduced ? 0 : 0.45, ease: "easeOut" }}
        />
      </svg>
    </div>
  );
}

export function GoogleAuthButton({
  label,
  loading,
  disabled,
  onClick,
}: {
  label: string;
  loading?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      data-testid="auth-google-btn"
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      onClick={onClick}
      className="flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-full border border-ink/20 bg-white px-5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-blue-soft/30 disabled:pointer-events-none disabled:opacity-55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
    >
      {loading ? (
        <span
          aria-hidden="true"
          className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-ink/25 border-t-ink"
        />
      ) : (
        <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
          <path
            fill="#4285F4"
            d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
          />
          <path
            fill="#34A853"
            d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
          />
          <path
            fill="#FBBC05"
            d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
          />
          <path
            fill="#EA4335"
            d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
          />
        </svg>
      )}
      <span>{label}</span>
    </button>
  );
}

export function mapValidationMessage(
  code: string | undefined,
  v: TranslationDictionary["auth"]["validation"]
): string | undefined {
  if (!code) return undefined;
  if (code in v) {
    return v[code as keyof typeof v];
  }
  return v.passwordRequired;
}

export function mapSupabaseAuthError(
  error: { message?: string; status?: number; code?: string } | null | undefined,
  errors: TranslationDictionary["auth"]["errors"],
  context: "login" | "signup" | "forgot" | "reset" | "google"
): string {
  const msg = (error?.message ?? "").toLowerCase();
  const code = (error?.code ?? "").toLowerCase();
  const status = error?.status ?? 0;

  if (status === 429 || msg.includes("rate limit") || msg.includes("too many")) {
    return errors.rateLimited;
  }
  if (msg.includes("fetch") || msg.includes("network") || msg.includes("failed to fetch")) {
    return errors.networkError;
  }
  if (context === "login") {
    if (
      code === "email_not_confirmed" ||
      msg.includes("email not confirmed") ||
      msg.includes("email_not_confirmed")
    ) {
      return errors.emailNotConfirmed;
    }
    return errors.invalidCredentials;
  }
  if (
    code === "user_already_exists" ||
    msg.includes("already registered") ||
    msg.includes("already exists") ||
    msg.includes("user_already_exists")
  ) {
    return errors.emailAlreadyUsed;
  }
  if (msg.includes("weak") || msg.includes("password should be")) {
    return errors.weakPassword;
  }
  if (msg.includes("expired") || msg.includes("invalid") || msg.includes("otp")) {
    return errors.expiredLink;
  }
  if (context === "google") {
    return errors.googleFailed;
  }
  return errors.generic;
}
