"use client";

import * as React from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { useI18n } from "@/i18n/i18n-context";
import {
  isSupabaseConfiguredClient,
  updateDemoPassword,
} from "@/lib/auth/demo-session";
import {
  resetPasswordSchema,
  type ResetPasswordInput,
} from "@/lib/auth/schemas";
import { createSupabaseBrowserClient } from "@/lib/auth/supabase-browser";
import { Button } from "@/components/ui";
import {
  AuthErrorBanner,
  mapSupabaseAuthError,
  mapValidationMessage,
  PasswordField,
  PasswordStrengthMeter,
  SuccessCheckmark,
} from "./auth-fields";
import { AuthShell } from "./auth-shell";

const emptySubscribe = () => () => {};

function getResetErrorParam(): string | null {
  if (typeof window === "undefined") return null;
  return new URLSearchParams(window.location.search).get("error");
}

export function ResetPasswordForm() {
  const { t } = useI18n();
  const a = t.auth;

  const [serverError, setServerError] = React.useState<string | null>(null);
  const [done, setDone] = React.useState(false);
  const expired = React.useSyncExternalStore(
    emptySubscribe,
    () => getResetErrorParam() === "expired",
    () => false
  );

  const {
    register,
    control,
    handleSubmit,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: "", confirmPassword: "" },
  });

  const watchedPassword = useWatch({ control, name: "password" }) ?? "";

  React.useEffect(() => {
    const firstField = (
      Object.keys(errors) as Array<keyof ResetPasswordInput>
    )[0];
    if (firstField) setFocus(firstField);
  }, [errors, setFocus]);

  const onSubmit = async (values: ResetPasswordInput) => {
    setServerError(null);

    if (!isSupabaseConfiguredClient()) {
      updateDemoPassword(values.password);
      setDone(true);
      return;
    }

    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setServerError(a.errors.generic);
      return;
    }

    try {
      const { error } = await supabase.auth.updateUser({
        password: values.password,
      });
      if (error) {
        setServerError(mapSupabaseAuthError(error, a.errors, "reset"));
        return;
      }
      setDone(true);
    } catch {
      setServerError(a.errors.networkError);
    }
  };

  if (expired) {
    return (
      <AuthShell title={a.resetExpiredTitle} subtitle={a.resetExpiredDesc}>
        <AuthErrorBanner message={a.errors.expiredLink} />
        <Link
          href="/forgot-password"
          className="inline-flex min-h-[48px] w-full items-center justify-center rounded-full border border-ink bg-lime px-6 py-3 text-base font-bold text-ink transition-transform hover:brightness-[0.98]"
        >
          {a.requestNewLinkBtn}
        </Link>
      </AuthShell>
    );
  }

  if (done) {
    return (
      <AuthShell title={a.resetSuccessTitle} subtitle={a.resetSuccessDesc}>
        <div className="flex flex-col items-center gap-4 py-2 text-center">
          <SuccessCheckmark />
          <Link
            href="/home"
            className="inline-flex min-h-[48px] w-full items-center justify-center rounded-full border border-ink bg-lime px-6 py-3 text-base font-bold text-ink transition-transform hover:brightness-[0.98]"
          >
            {a.continueToAppBtn}
          </Link>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell title={a.resetTitle} subtitle={a.resetSubtitle}>
      <AuthErrorBanner message={serverError} />

      <form
        noValidate
        onSubmit={handleSubmit(onSubmit)}
        className="flex flex-col gap-4"
      >
        <div>
          <PasswordField
            id="reset-password"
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

        <PasswordField
          id="reset-confirm"
          label={a.confirmPasswordLabel}
          autoComplete="new-password"
          placeholder={a.confirmPasswordPlaceholder}
          showLabel={a.showPasswordAria}
          hideLabel={a.hidePasswordAria}
          errorMessage={mapValidationMessage(
            errors.confirmPassword?.message,
            a.validation
          )}
          {...register("confirmPassword")}
        />

        <Button
          type="submit"
          variant="primary"
          size="lg"
          loading={isSubmitting}
          disabled={isSubmitting}
          data-testid="auth-reset-submit"
          className="w-full"
        >
          {a.resetBtn}
        </Button>
      </form>
    </AuthShell>
  );
}
