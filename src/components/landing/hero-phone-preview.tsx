"use client";

import * as React from "react";
import { Cloud, IndianRupee, Leaf, Mic } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useToday } from "@/hooks/use-today";
import { useI18n } from "@/i18n/i18n-context";
import type { HeroPreviewData } from "@/lib/landing/hero-preview-data";
import { SampleLabel } from "@/components/ui/sample-label";
import { DecisionCard } from "@/components/home/decision-card";
import { Shimmer } from "@/components/motion";

export interface HeroPhonePreviewProps {
  previewData: HeroPreviewData | null;
}

const TOP_BUBBLES = [
  {
    id: "mic",
    Icon: Mic,
    desktopPosClass: "sm:top-8 sm:left-0",
    drift: -7,
    duration: 5.8,
    px: 10,
    py: 8,
  },
  {
    id: "cloud",
    Icon: Cloud,
    desktopPosClass: "sm:top-10 sm:right-0",
    drift: 7,
    duration: 6.4,
    px: -10,
    py: 8,
  },
] as const;

const BOTTOM_BUBBLES = [
  {
    id: "leaf",
    Icon: Leaf,
    desktopPosClass: "sm:bottom-16 sm:left-0",
    drift: 6,
    duration: 6.8,
    px: 12,
    py: -8,
  },
  {
    id: "rupee",
    Icon: IndianRupee,
    desktopPosClass: "sm:bottom-14 sm:right-0",
    drift: -6,
    duration: 6.1,
    px: -12,
    py: -8,
  },
] as const;

export function HeroPhonePreview({ previewData }: HeroPhonePreviewProps) {
  const { locale, t } = useI18n();
  const { season } = useToday();
  const h = t.landingPage.hero;
  const prefersReduced = useReducedMotion();

  const stageRef = React.useRef<HTMLDivElement | null>(null);
  const [liteMode, setLiteMode] = React.useState(false);
  const [pointerOffset, setPointerOffset] = React.useState<{
    x: number;
    y: number;
  }>({ x: 0, y: 0 });

  React.useEffect(() => {
    const check = () => {
      setLiteMode(
        typeof document !== "undefined" &&
          document.documentElement.getAttribute("data-lite-visuals") === "true"
      );
    };
    check();
    const obs = new MutationObserver(check);
    obs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-lite-visuals"],
    });
    return () => obs.disconnect();
  }, []);

  const disableMotion = Boolean(prefersReduced) || liteMode;

  const handlePointerMove = React.useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (disableMotion || e.pointerType === "touch") return;
      const el = stageRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
      const ny = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
      setPointerOffset({
        x: Math.max(-1, Math.min(1, nx)),
        y: Math.max(-1, Math.min(1, ny)),
      });
    },
    [disableMotion]
  );

  const resetPointer = React.useCallback(() => {
    setPointerOffset({ x: 0, y: 0 });
  }, []);

  const seasonLabel = locale === "hi" ? season.nameHi : season.nameEn;

  const renderBubble = (
    bubble:
      | (typeof TOP_BUBBLES)[number]
      | (typeof BOTTOM_BUBBLES)[number]
  ) => {
    const { id, Icon, desktopPosClass, drift, duration, px, py } = bubble;
    return (
      <div
        key={id}
        aria-hidden="true"
        data-testid={`hero-float-bubble-${id}`}
        className={`pointer-events-none z-20 transition-transform duration-300 ease-out sm:absolute ${desktopPosClass}`}
        style={{
          transform: disableMotion
            ? undefined
            : `translate3d(${(pointerOffset.x * px).toFixed(1)}px, ${(pointerOffset.y * py).toFixed(1)}px, 0)`,
        }}
      >
        <motion.div
          animate={disableMotion ? undefined : { y: [0, drift, 0] }}
          transition={
            disableMotion
              ? undefined
              : {
                  duration,
                  repeat: Infinity,
                  ease: "easeInOut",
                }
          }
          className="flex h-11 w-11 items-center justify-center rounded-2xl border border-white/95 bg-white/88 shadow-[0_12px_28px_-12px_rgba(8,9,11,0.16),inset_0_1px_0_rgba(255,255,255,0.95)] ring-1 ring-ink/10 sm:h-12 sm:w-12"
        >
          <Icon className="h-5 w-5 text-ink" strokeWidth={1.6} />
        </motion.div>
      </div>
    );
  };

  return (
    <div
      ref={stageRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={resetPointer}
      className="relative mx-auto flex w-full max-w-[496px] flex-col items-center px-2 pt-4 pb-2 sm:px-14 sm:pt-12 sm:pb-4"
    >
      {/* Blue arch + tiny lime dot "sun" peeking visibly behind the phone */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-3 top-4 bottom-10 z-0 flex items-start justify-center sm:inset-x-6 sm:top-2 sm:bottom-12"
      >
        <div className="relative h-[340px] w-full max-w-[416px] rounded-t-full border border-blue/80 bg-blue-soft/65 sm:h-[380px] sm:max-w-[432px]">
          <span className="absolute top-3.5 right-14 h-3 w-3 rounded-full border border-ink/35 bg-lime sm:top-5 sm:right-12" />
        </div>
      </div>

      {/* Mobile: clean non-overlapping top bubble row; Desktop/Tablet: outer corner floats */}
      <div className="relative z-20 flex w-full max-w-[356px] items-center justify-between px-2 pb-4 sm:contents">
        {TOP_BUBBLES.map(renderBubble)}
      </div>

      {/* Clean CSS Glass Phone Frame (7s float loop, transform-only) */}
      <motion.div
        data-testid="hero-phone-frame"
        animate={disableMotion ? undefined : { y: [0, -8, 0] }}
        transition={
          disableMotion
            ? undefined
            : {
                duration: 7,
                repeat: Infinity,
                ease: "easeInOut",
              }
        }
        className="glass-surface glass-frost relative z-10 w-full max-w-[356px] rounded-[36px] border border-ink/15 p-3 shadow-[0_28px_60px_-24px_rgba(8,9,11,0.18)] sm:max-w-[376px] sm:p-3.5"
      >
        {/* Minimal top speaker bar */}
        <div
          aria-hidden="true"
          className="mx-auto mb-2.5 h-1.5 w-14 rounded-full bg-ink/15"
        />

        {/* Real DecisionCard (compact variant with mock data) */}
        {previewData ? (
          <DecisionCard
            data={previewData.dashboard}
            locale={locale}
            t={t}
            layoutId="landing-hero-decision-tabs"
            compact
            hideDisclaimer
            headerSeasonLabel={seasonLabel}
            className="w-full"
          />
        ) : (
          <div className="glass-solid-frost flex flex-col gap-3 rounded-[24px] p-4">
            <div className="flex items-center justify-between">
              <Shimmer className="h-4 w-16 rounded-full" />
              <Shimmer className="h-3.5 w-20 rounded-full" />
            </div>
            <Shimmer className="h-10 w-full rounded-full" />
            <Shimmer className="h-8 w-40 rounded-xl" />
            <Shimmer className="h-6 w-28 rounded-full" />
            <Shimmer className="h-4 w-full rounded-md" />
          </div>
        )}
      </motion.div>

      {/* Mobile: clean non-overlapping bottom bubble row; Desktop/Tablet: outer corner floats */}
      <div className="relative z-20 flex w-full max-w-[356px] items-center justify-between px-2 pt-3 sm:contents">
        {BOTTOM_BUBBLES.map(renderBubble)}
      </div>

      {/* Single SampleLabel under the phone */}
      <div className="relative z-10 mt-3.5 flex justify-center sm:mt-4">
        <SampleLabel label={h.sampleLabel} />
      </div>
    </div>
  );
}
