"use client";

import * as React from "react";
import { MotionConfig } from "motion/react";
import { useAppStore } from "@/stores/app-store";
import { useMotionStore } from "@/stores/motion-store";

interface NavigatorWithMemory extends Navigator {
  deviceMemory?: number;
}

export function MotionRoot({ children }: { children: React.ReactNode }) {
  const reducedMotionPreview = useMotionStore((s) => s.reducedMotionPreview);
  const liteVisuals = useAppStore((s) => s.liteVisuals);
  const liteVisualsAutoDetected = useAppStore((s) => s.liteVisualsAutoDetected);
  const setLiteVisuals = useAppStore((s) => s.setLiteVisuals);

  React.useEffect(() => {
    if (!liteVisualsAutoDetected && typeof navigator !== "undefined") {
      const nav = navigator as NavigatorWithMemory;
      const isLowMemory =
        typeof nav.deviceMemory === "number" && nav.deviceMemory <= 4;
      const isLowConcurrency =
        typeof nav.hardwareConcurrency === "number" &&
        nav.hardwareConcurrency > 0 &&
        nav.hardwareConcurrency <= 4;
      if (isLowMemory || isLowConcurrency) {
        setLiteVisuals(true, true);
      }
    }
  }, [liteVisualsAutoDetected, setLiteVisuals]);

  React.useEffect(() => {
    if (reducedMotionPreview) {
      document.documentElement.setAttribute("data-reduced-motion", "true");
    } else {
      document.documentElement.removeAttribute("data-reduced-motion");
    }
  }, [reducedMotionPreview]);

  React.useEffect(() => {
    if (liteVisuals) {
      document.documentElement.setAttribute("data-lite-visuals", "true");
    } else {
      document.documentElement.removeAttribute("data-lite-visuals");
    }
  }, [liteVisuals]);

  return (
    <MotionConfig reducedMotion={reducedMotionPreview ? "always" : "user"}>
      {children}
    </MotionConfig>
  );
}
