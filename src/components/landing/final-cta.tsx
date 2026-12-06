"use client";

import * as React from "react";
import Link from "next/link";
import { useI18n } from "@/i18n/i18n-context";
import { useAuthSession } from "@/lib/auth/use-auth-session";
import { useAppStore } from "@/stores/app-store";
import { HeadlineDot } from "@/components/ui/headline-dot";

const emptySubscribe = () => () => {};

export function FinalCtaSection() {
  const { t } = useI18n();
  const c = t.landingPage.finalCta;
  const auth = useAuthSession();
  const onboardingCompleted = useAppStore((s) => s.onboardingCompleted);

  const mounted = React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const signedIn = mounted && auth.status === "authenticated";
  const openAppHref = onboardingCompleted ? "/home" : "/start";

  return (
    <section
      id="final-cta"
      aria-labelledby="final-cta-heading"
      className="landing-section relative w-full overflow-x-clip py-14 sm:py-20"
    >
      {/* Heavier calm smoke glow behind CTA panel */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
      >
        <div
          className="mx-auto h-[420px] w-[720px] max-w-full rounded-full opacity-75 blur-3xl"
          style={{
            background:
              "radial-gradient(circle, rgba(168,201,200,0.68) 0%, rgba(217,232,231,0.34) 55%, transparent 78%)",
          }}
        />
      </div>

      <div className="mx-auto w-full max-w-[1200px] px-4 sm:px-6">
        <div className="glass-surface glass-frost diary-lines relative overflow-hidden rounded-[28px] p-8 sm:p-12 lg:p-14">
          {/* Blue arch + tiny lime dot "sun" accent */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute right-6 -bottom-6 hidden h-48 w-40 rounded-t-full border border-blue/80 bg-blue-soft/60 sm:block lg:right-12 lg:h-56 lg:w-44"
          >
            <span className="absolute top-6 right-7 h-3 w-3 rounded-full border border-ink/35 bg-lime" />
          </div>

          <div className="relative z-10 flex max-w-xl flex-col items-start gap-5">
            <p className="eyebrow text-ink-muted">{c.eyebrow}</p>

            <h2
              id="final-cta-heading"
              className="landing-h2 font-display text-ink"
            >
              <HeadlineDot text={c.headline} dotSize="md" />
            </h2>

            <p className="max-w-lg text-base leading-relaxed text-ink-muted sm:text-lg">
              {c.subline}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              {signedIn ? (
                <Link
                  href={openAppHref}
                  data-testid="landing-final-open-app"
                  className="inline-flex min-h-[48px] items-center justify-center rounded-full border border-ink bg-lime px-6 py-3 text-base font-bold text-ink transition-transform hover:brightness-[0.98] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                >
                  {c.openBtn}
                </Link>
              ) : (
                <>
                  <Link
                    href="/signup"
                    data-testid="landing-final-create-cta"
                    className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-ink bg-lime px-5 py-2.5 text-sm font-bold text-ink transition-transform hover:brightness-[0.98] active:scale-[0.98] sm:min-h-[48px] sm:px-6 sm:py-3 sm:text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                  >
                    {c.createBtn}
                  </Link>
                  <Link
                    href="/login"
                    data-testid="landing-final-login-cta"
                    className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-ink/20 bg-white/85 px-5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-white sm:min-h-[48px] sm:px-6 sm:py-3 sm:text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                  >
                    {c.loginBtn}
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
