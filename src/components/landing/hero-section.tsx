"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowDown } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useI18n } from "@/i18n/i18n-context";
import type { HeroPreviewData } from "@/lib/landing/hero-preview-data";
import { springTransition } from "@/components/motion";
import { HeroPhonePreview } from "./hero-phone-preview";

export interface HeroSectionProps {
  previewData: HeroPreviewData | null;
}

export function HeroSection({ previewData }: HeroSectionProps) {
  const { t } = useI18n();
  const h = t.landingPage.hero;
  const prefersReduced = useReducedMotion();

  const baseSpring = springTransition(prefersReduced, "gentle");

  // Split last line so only the final word carries the blue highlighter + trailing lime dot
  const line3Parts = h.line3.trim().split(/\s+/);
  const lastWord = line3Parts.pop() ?? h.line3;
  const line3Lead = line3Parts.join(" ");

  const lines = [h.line1, h.line2] as const;

  const handleScrollHow = (e: React.MouseEvent<HTMLAnchorElement>) => {
    const target = document.getElementById("how-it-works");
    if (target) {
      e.preventDefault();
      target.scrollIntoView({
        behavior: prefersReduced ? "auto" : "smooth",
        block: "start",
      });
    }
  };

  return (
    <section
      id="hero"
      aria-labelledby="landing-hero-heading"
      className="relative flex min-h-[100svh] w-full items-center overflow-x-clip pt-6 pb-10 sm:py-12 lg:py-14"
    >
      {/* Calm smoky background radials */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-20 overflow-hidden"
      >
        <div
          className="absolute -top-24 -left-20 h-[420px] w-[420px] rounded-full opacity-55 blur-3xl sm:h-[540px] sm:w-[540px]"
          style={{
            background:
              "radial-gradient(circle, rgba(168,201,200,0.68) 0%, rgba(217,232,231,0.32) 55%, transparent 76%)",
          }}
        />
        <div
          className="absolute top-12 right-0 h-[400px] w-[400px] rounded-full opacity-55 blur-3xl sm:h-[580px] sm:w-[580px]"
          style={{
            background:
              "radial-gradient(circle, rgba(168,201,200,0.6) 0%, rgba(217,232,231,0.26) 58%, transparent 78%)",
          }}
        />
      </div>

      <div className="mx-auto grid w-full max-w-[1200px] grid-cols-1 items-center gap-10 px-4 sm:px-6 lg:grid-cols-[minmax(0,1.22fr)_minmax(0,1fr)] lg:gap-10">
        {/* Left Column (55% on desktop) */}
        <div className="flex flex-col items-start gap-6">
          <p className="eyebrow text-[11px] tracking-[0.09em] text-ink-muted sm:text-xs">
            {h.eyebrow}
          </p>

          {/* 3-line display headline: spring stagger, blue swipe under final word, lime dot */}
          <h1
            id="landing-hero-heading"
            data-testid="landing-hero-h1"
            className="landing-h1 font-display flex flex-col gap-1 text-ink"
          >
            {lines.map((line, idx) => (
              <motion.span
                key={line}
                initial={
                  prefersReduced
                    ? { opacity: 1, y: 0 }
                    : { opacity: 0, y: 16 }
                }
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  ...baseSpring,
                  delay: prefersReduced ? 0 : idx * 0.09,
                }}
                className="block whitespace-nowrap"
              >
                {line}
              </motion.span>
            ))}

            <motion.span
              key={h.line3}
              initial={
                prefersReduced
                  ? { opacity: 1, y: 0 }
                  : { opacity: 0, y: 16 }
              }
              animate={{ opacity: 1, y: 0 }}
              transition={{
                ...baseSpring,
                delay: prefersReduced ? 0 : 0.18,
              }}
              className="block whitespace-nowrap"
            >
              {line3Lead ? `${line3Lead} ` : ""}
              <span className="relative inline-block">
                <span className="relative z-10">{lastWord}</span>
                {/* Hand-drawn blue (#A8C9C8) highlighter swipe drawn in after 600ms */}
                <svg
                  aria-hidden="true"
                  viewBox="0 0 220 34"
                  preserveAspectRatio="none"
                  className="pointer-events-none absolute -right-1 bottom-[0.04em] -left-1 z-0 h-[0.42em] w-[calc(100%+0.5rem)] overflow-visible"
                >
                  <motion.path
                    d="M4 22 C 58 14, 152 15, 214 20"
                    fill="none"
                    stroke="#A8C9C8"
                    strokeWidth="16"
                    strokeLinecap="round"
                    strokeOpacity="0.65"
                    initial={{
                      pathLength: prefersReduced ? 1 : 0,
                      opacity: prefersReduced ? 1 : 0.25,
                    }}
                    animate={{ pathLength: 1, opacity: 1 }}
                    transition={
                      prefersReduced
                        ? { duration: 0 }
                        : {
                            delay: 0.6,
                            duration: 0.65,
                            ease: [0.22, 1, 0.36, 1],
                          }
                    }
                  />
                </svg>
                <span
                  aria-hidden="true"
                  className="ml-1.5 inline-block h-[0.2em] w-[0.2em] rounded-full bg-lime ring-1 ring-ink/35 align-baseline"
                />
              </span>
            </motion.span>
          </h1>

          {/* Single crisp sub-line */}
          <p className="max-w-xl text-base leading-relaxed text-ink-muted sm:text-lg">
            {h.subline}
          </p>

          {/* Primary lime CTA (-> /signup) + Glass outline secondary CTA (smooth scroll) */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              href="/signup"
              data-testid="landing-hero-start-cta"
              className="inline-flex min-h-[48px] items-center justify-center rounded-full border border-ink bg-lime px-6 py-3 text-base font-bold text-ink transition-transform hover:brightness-[0.98] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-ivory"
            >
              {h.ctaPrimary}
            </Link>

            <a
              href="#how-it-works"
              data-testid="landing-hero-how-cta"
              onClick={handleScrollHow}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full border border-ink/20 bg-white/80 px-5 py-3 text-base font-semibold text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.95)] transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
            >
              <span>{h.ctaSecondary}</span>
              <ArrowDown className="h-4 w-4 text-ink" strokeWidth={1.6} />
            </a>
          </div>

          <p className="text-sm font-medium text-ink-muted">{h.freeNote}</p>
        </div>

        {/* Right Column (45% on desktop) */}
        <div className="flex justify-center lg:justify-end">
          <HeroPhonePreview previewData={previewData} />
        </div>
      </div>
    </section>
  );
}
