"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, Wheat } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useI18n } from "@/i18n/i18n-context";
import { isSupabaseConfiguredClient } from "@/lib/auth/demo-session";
import { cn } from "@/lib/utils";
import { HeadlineDot } from "@/components/ui";
import { springTransition } from "@/components/motion";

export interface AuthShellProps {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}

export function AuthShell({ title, subtitle, children }: AuthShellProps) {
  const { locale, setLocale, t } = useI18n();
  const a = t.auth;
  const prefersReduced = useReducedMotion();
  const isSupabaseConfigured = isSupabaseConfiguredClient();

  return (
    <div className="relative flex min-h-dvh w-full flex-col overflow-x-clip">
      {/* Subtle smoky background radials matching design tokens */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
      >
        <div
          className="absolute -top-24 -left-20 h-[420px] w-[420px] rounded-full opacity-55 blur-3xl sm:h-[540px] sm:w-[540px]"
          style={{
            background:
              "radial-gradient(circle, rgba(168,201,200,0.68) 0%, rgba(217,232,231,0.3) 56%, transparent 78%)",
          }}
        />
        <div
          className="absolute right-0 bottom-0 h-[420px] w-[420px] rounded-full opacity-50 blur-3xl sm:h-[540px] sm:w-[540px]"
          style={{
            background:
              "radial-gradient(circle, rgba(168,201,200,0.58) 0%, rgba(217,232,231,0.24) 56%, transparent 78%)",
          }}
        />
      </div>

      {/* Top minimal auth header: Brand home link + हिं | EN switcher */}
      <header className="mx-auto flex w-full max-w-[1200px] items-center justify-between gap-3 px-4 pt-5 pb-2 sm:px-6">
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-full pr-2 text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-ink/15 bg-blue-soft">
            <Wheat className="h-4 w-4 text-ink" strokeWidth={1.6} aria-hidden="true" />
          </span>
          <span
            lang="en"
            style={{
              fontFamily:
                "var(--font-bricolage), var(--font-inter-tight), system-ui, sans-serif",
              letterSpacing: "-0.02em",
            }}
            className="text-base font-extrabold text-ink"
          >
            {a.backHome}
          </span>
        </Link>

        <div
          role="group"
          aria-label={t.lang.toggleLabel}
          className="inline-flex min-h-[40px] items-center rounded-full border border-ink/15 bg-white/85 p-0.5"
        >
          <button
            type="button"
            data-testid="auth-lang-hi"
            onClick={() => setLocale("hi")}
            aria-pressed={locale === "hi"}
            className={cn(
              "min-h-[34px] cursor-pointer rounded-full px-2.5 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink",
              locale === "hi" ? "bg-blue-soft text-ink" : "text-ink-muted hover:text-ink"
            )}
          >
            हिं
          </button>
          <span aria-hidden="true" className="mx-0.5 h-3.5 w-px bg-ink/15" />
          <button
            type="button"
            data-testid="auth-lang-en"
            onClick={() => setLocale("en")}
            aria-pressed={locale === "en"}
            className={cn(
              "min-h-[34px] cursor-pointer rounded-full px-2.5 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink",
              locale === "en" ? "bg-blue-soft text-ink" : "text-ink-muted hover:text-ink"
            )}
          >
            EN
          </button>
        </div>
      </header>

      {/* Main Split-Screen Container */}
      <main
        id="main-content"
        className="mx-auto grid w-full max-w-[1200px] flex-1 grid-cols-1 items-center gap-8 px-4 py-6 sm:px-6 lg:grid-cols-2 lg:gap-12 lg:py-10"
      >
        {/* Mobile Brand Strip on top (< lg) */}
        <div className="flex items-center justify-between gap-3 rounded-[20px] border border-blue bg-blue-soft/45 px-4 py-3 lg:hidden">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-ink/15 bg-white">
              <Wheat className="h-4 w-4 text-ink" strokeWidth={1.6} aria-hidden="true" />
            </span>
            <p className="text-sm font-semibold text-ink">{a.brandTagline}</p>
          </div>
          <span
            aria-hidden="true"
            className="h-2.5 w-2.5 shrink-0 rounded-full border border-ink/30 bg-lime"
          />
        </div>

        {/* LEFT COLUMN: Glass Form Card */}
        <motion.div
          initial={prefersReduced ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={springTransition(prefersReduced, "gentle")}
          className="mx-auto w-full max-w-[460px]"
        >
          <div className="glass-surface glass-frost flex flex-col gap-5 rounded-[28px] p-6 sm:p-8">
            {/* Permanent Demo sign-in banner when Supabase keys are missing */}
            {!isSupabaseConfigured && (
              <div
                role="note"
                data-testid="auth-demo-banner"
                className="flex items-center gap-2.5 rounded-[18px] border border-blue bg-blue-soft/65 px-3.5 py-2.5 text-xs font-semibold text-ink"
              >
                <AlertTriangle
                  className="h-4 w-4 shrink-0 text-warn"
                  strokeWidth={1.6}
                  aria-hidden="true"
                />
                <span>{a.demoBanner}</span>
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <h1 className="font-display text-2xl font-extrabold text-ink sm:text-3xl">
                <HeadlineDot text={title} dotSize="md" />
              </h1>
              <p className="text-sm leading-relaxed text-ink-muted sm:text-base">
                {subtitle}
              </p>
            </div>

            {children}
          </div>
        </motion.div>

        {/* RIGHT COLUMN (Desktop): Quiet Brand Panel — Blue Arch, Lime Sun, Wheat Logo & Tagline */}
        <aside
          aria-label={t.brand.name}
          className="hidden h-full min-h-[540px] items-center justify-center lg:flex"
        >
          <div className="glass-surface glass-solid-frost relative flex h-full max-h-[620px] w-full max-w-[500px] flex-col items-center justify-center overflow-hidden rounded-[32px] border border-ink/12 p-10 text-center">
            {/* Powder-Blue arch + tiny lime dot "sun" */}
            <div
              aria-hidden="true"
              className="pointer-events-none relative mb-8 flex h-[280px] w-[240px] flex-col items-center justify-center rounded-t-full border border-blue bg-blue-soft/65"
            >
              <span className="absolute top-6 right-8 h-3.5 w-3.5 rounded-full border border-ink/35 bg-lime" />
              <div className="flex h-16 w-16 items-center justify-center rounded-full border border-ink/15 bg-white shadow-sm">
                <Wheat className="h-7 w-7 text-ink" strokeWidth={1.6} />
              </div>
              <span
                lang="en"
                style={{
                  fontFamily:
                    "var(--font-bricolage), var(--font-inter-tight), system-ui, sans-serif",
                  letterSpacing: "-0.02em",
                }}
                className="mt-4 text-lg font-extrabold text-ink"
              >
                {t.brand.name}
              </span>
            </div>

            <p className="max-w-sm font-display text-xl font-bold text-ink">
              {a.brandTagline}
            </p>
          </div>
        </aside>
      </main>
    </div>
  );
}
