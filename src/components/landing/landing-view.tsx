"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import type { HeroPreviewData } from "@/lib/landing/hero-preview-data";
import { HeroSection } from "./hero-section";

const RealityStrip = dynamic(
  () => import("./reality-strip").then((m) => m.RealityStrip)
);
const HowItWorksSection = dynamic(
  () => import("./how-it-works").then((m) => m.HowItWorksSection)
);
const FeaturesBentoSection = dynamic(
  () => import("./features-bento").then((m) => m.FeaturesBentoSection)
);
const HonestByDesignSection = dynamic(
  () => import("./honest-by-design").then((m) => m.HonestByDesignSection)
);
const FinalCtaSection = dynamic(
  () => import("./final-cta").then((m) => m.FinalCtaSection)
);
const LandingFooter = dynamic(
  () => import("./landing-footer").then((m) => m.LandingFooter)
);

export function LandingView() {
  const [previewData, setPreviewData] = React.useState<HeroPreviewData | null>(
    null
  );

  React.useEffect(() => {
    let active = true;
    void import("@/lib/landing/hero-preview-data")
      .then((mod) => mod.buildHeroPreviewData())
      .then((data) => {
        if (active) setPreviewData(data);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="flex w-full flex-col">
      {/* S1 Hero */}
      <HeroSection previewData={previewData} />

      {/* S3 Reality Strip */}
      <RealityStrip />

      {/* S4 Branching Flow: How It Works */}
      <HowItWorksSection />

      {/* S5 Features Bento */}
      <FeaturesBentoSection />

      {/* S6 Honest by Design */}
      <HonestByDesignSection />

      {/* S7 Final CTA */}
      <FinalCtaSection />

      {/* Footer */}
      <LandingFooter />
    </div>
  );
}
