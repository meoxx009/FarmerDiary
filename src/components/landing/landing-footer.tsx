"use client";

import * as React from "react";
import Link from "next/link";
import { Wheat } from "lucide-react";
import { useI18n } from "@/i18n/i18n-context";
import { useToday } from "@/hooks/use-today";

export function LandingFooter() {
  const { t } = useI18n();
  const { today } = useToday();
  const ft = t.landingPage.footer;
  const currentYear = today.slice(0, 4);

  const links = [
    { href: "/#how-it-works", label: ft.howItWorks },
    { href: "/#features", label: ft.features },
    { href: "/privacy", label: ft.privacy },
    { href: "/terms", label: ft.terms },
  ] as const;

  return (
    <footer
      data-testid="landing-footer"
      className="w-full border-t border-ink/12 bg-white/40 py-10 sm:py-12"
    >
      <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-6 px-4 sm:px-6">
        <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
          {/* Brand + one-line description */}
          <div className="flex flex-col gap-1.5">
            <Link
              href="/"
              className="flex w-fit items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-full border border-ink/15 bg-blue-soft">
                <Wheat
                  className="h-4 w-4 text-ink"
                  strokeWidth={1.6}
                  aria-hidden="true"
                />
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
                {t.brand.name}
              </span>
            </Link>
            <p className="text-sm text-ink-muted">{ft.brandDesc}</p>
          </div>

          {/* 4 Footer Links: How it works, Features, Privacy, Terms */}
          <nav aria-label={ft.copyright} className="flex flex-wrap items-center gap-5">
            {links.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="inline-flex min-h-[44px] items-center text-sm font-medium text-ink transition-colors hover:text-ink-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="border-t border-ink/10 pt-5">
          <p className="text-xs font-medium text-ink-muted">
            © {currentYear} {ft.copyright}
          </p>
        </div>
      </div>
    </footer>
  );
}
