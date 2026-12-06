"use client";

import * as React from "react";
import { animate, useMotionValue, useReducedMotion } from "motion/react";

export interface CountUpProps {
  value: number;
  from?: number;
  duration?: number;
  locale?: "en-IN" | "hi-IN";
  minimumFractionDigits?: number;
  maximumFractionDigits?: number;
  start?: boolean;
  className?: string;
}

export function CountUp({
  value,
  from = 0,
  duration = 1.1,
  locale = "en-IN",
  minimumFractionDigits = 0,
  maximumFractionDigits = 0,
  start = true,
  className,
}: CountUpProps) {
  const prefersReduced = useReducedMotion();
  const motionVal = useMotionValue(from);

  const format = React.useCallback(
    (num: number) =>
      new Intl.NumberFormat(locale, {
        minimumFractionDigits,
        maximumFractionDigits,
      }).format(maximumFractionDigits === 0 ? Math.round(num) : num),
    [locale, minimumFractionDigits, maximumFractionDigits]
  );

  const [animatedDisplay, setAnimatedDisplay] = React.useState<string>(() =>
    format(from)
  );

  React.useEffect(() => {
    if (prefersReduced || !start) {
      return;
    }

    const controls = animate(motionVal, value, {
      duration,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => {
        setAnimatedDisplay(format(latest));
      },
    });

    return () => controls.stop();
  }, [value, duration, motionVal, prefersReduced, start, format]);

  return (
    <span className={className}>
      {prefersReduced ? format(value) : animatedDisplay}
    </span>
  );
}
