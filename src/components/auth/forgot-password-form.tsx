"use client";

import * as React from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useI18n } from "@/i18n/i18n-context";
import { isSupabaseConfiguredClient } from "@/lib/auth/demo-session";
import {
  forgotPasswordSchema,
  type ForgotPasswordInput,
} from "@/lib/auth/schemas";
import { createSupabaseBrowserClient } from "@/lib/auth/supabase-browser";
import { Button, Input, Label } from "@/components/ui";
import {
  AuthErrorBanner,
  AuthInlineError,
  mapSupabaseAuthError,
  mapValidationMessage,
  SuccessCheckmark,
} from "./auth-fields";
import { AuthShell } from "./auth-shell";

export function ForgotPasswordForm() {
  const { t } = useI18n();
  const a = t.auth;

  const [serverError, setServerError] = React.useState<string | null>(null);
  const [sentEmail, setSentEmail] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
  });

  React.useEffect(() => {
    if (errors.email) setFocus("email");
  }, [errors.email, setFocus]);

  const onSubmit = async (values: ForgotPasswordInput) => {
    setServerError(null);

    if (!isSupabaseConfiguredClient()) {
      setSentEmail(values.email.trim());
      return;
    }

    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setServerError(a.errors.generic);
      return;
    }

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(
        values.email.trim(),
        {
          redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
        }
      );
      if (error) {
        setServerError(mapSupabaseAuthError(error, a.errors, "forgot"));
        return;
      }
      setSentEmail(values.email.trim());
    } catch {
      setServerError(a.errors.networkError);
    }
  };

  if (sentEmail) {
    return (
      <AuthShell title={a.forgotSuccessTitle} subtitle={a.forgotSuccessDesc}>
        <div className="flex flex-col items-center gap-4 py-2 text-center">
          <SuccessCheckmark />
          <p className="rounded-full border border-ink/15 bg-white px-4 py-1.5 text-sm font-semibold text-ink">
            {sentEmail}
          </p>
          <Link
            href="/login"
            className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-ink/20 bg-white/85 px-6 py-2.5 text-sm font-semibold text-ink hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
          >
            {a.loginLink}
          </Link>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell title={a.forgotTitle} subtitle={a.forgotSubtitle}>
      <AuthErrorBanner message={serverError} />

      <form
        noValidate
        onSubmit={handleSubmit(onSubmit)}
        className="flex flex-col gap-4"
      >
        <div>
          <Label htmlFor="forgot-email">{a.emailLabel}</Label>
          <Input
            id="forgot-email"
            type="email"
            autoComplete="email"
            placeholder={a.emailPlaceholder}
            aria-invalid={errors.email ? "true" : undefined}
            aria-describedby={errors.email ? "forgot-email-error" : undefined}
            {...register("email")}
          />
          <AuthInlineError
            id="forgot-email-error"
            message={mapValidationMessage(errors.email?.message, a.validation)}
          />
        </div>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          loading={isSubmitting}
          disabled={isSubmitting}
          data-testid="auth-forgot-submit"
          className="w-full"
        >
          {a.forgotBtn}
        </Button>
      </form>

      <div className="border-t border-ink/12 pt-4 text-center text-sm">
        <Link
          href="/login"
          className="inline-flex min-h-[40px] items-center font-semibold text-ink underline decoration-ink/35 underline-offset-4 hover:decoration-ink"
        >
          {a.loginLink}
        </Link>
      </div>
    </AuthShell>
  );
}
