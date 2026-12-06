"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useI18n } from "@/i18n/i18n-context";
import { sanitizeRedirect } from "@/lib/auth/redirect";
import { useAppStore } from "@/stores/app-store";
import { Button, Glass, HeadlineDot } from "@/components/ui";
import { StepCrop } from "./step-crop";
import { StepLanguage } from "./step-language";
import { StepLocation } from "./step-location";

type WizardStep = 1 | 2 | 3;

const STEP_EVENT = "fd-wizard-step";

function parseStepFromUrl(): WizardStep {
  if (typeof window === "undefined") return 1;
  const raw = new URLSearchParams(window.location.search).get("step");
  if (raw === "2") return 2;
  if (raw === "3") return 3;
  return 1;
}

function resolveSafeNextUrl(): string {
  if (typeof window === "undefined") return "/home";
  const raw = new URLSearchParams(window.location.search).get("next");
  return sanitizeRedirect(raw, "/home");
}

function subscribeStep(callback: () => void): () => void {
  window.addEventListener("popstate", callback);
  window.addEventListener(STEP_EVENT, callback);
  return () => {
    window.removeEventListener("popstate", callback);
    window.removeEventListener(STEP_EVENT, callback);
  };
}

export function OnboardingWizard() {
  const router = useRouter();
  const { t } = useI18n();
  const ob = t.onboarding;
  const prefersReduced = useReducedMotion();

  const stateCode = useAppStore((s) => s.state);
  const districtCode = useAppStore((s) => s.district);
  const completeOnboarding = useAppStore((s) => s.completeOnboarding);

  const step = React.useSyncExternalStore(
    subscribeStep,
    parseStepFromUrl,
    (): WizardStep => 1
  );
  const [direction, setDirection] = React.useState<1 | -1>(1);
  const [finished, setFinished] = React.useState(false);

  const goToStep = (next: WizardStep) => {
    setDirection(next >= step ? 1 : -1);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("step", String(next));
      window.history.pushState({ step: next }, "", url.toString());
      window.dispatchEvent(new Event(STEP_EVENT));
    }
  };

  const handleFinish = () => {
    const missingLocation = !stateCode || !districtCode;
    completeOnboarding(missingLocation);
    setFinished(true);
    const nextUrl = resolveSafeNextUrl();
    window.setTimeout(
      () => {
        router.push(nextUrl);
      },
      prefersReduced ? 150 : 950
    );
  };

  const handleSkip = () => {
    completeOnboarding(!stateCode || !districtCode);
    router.push(resolveSafeNextUrl());
  };

  if (finished) {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-1 items-center justify-center py-8">
        <Glass
          variant="frost"
          className="flex w-full flex-col items-center gap-4 p-8 text-center sm:p-10"
        >
          <div className="flex h-16 w-16 items-center justify-center rounded-full border border-ink/25 bg-lime">
            <svg
              viewBox="0 0 36 36"
              className="h-9 w-9"
              fill="none"
              aria-hidden="true"
            >
              <motion.path
                d="M9 18.5 L15.5 25 L27.5 11.5"
                stroke="#08090B"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
                initial={prefersReduced ? { pathLength: 1 } : { pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={
                  prefersReduced
                    ? { duration: 0 }
                    : { duration: 0.45, ease: [0.22, 1, 0.36, 1] }
                }
              />
            </svg>
          </div>
          <h1 className="font-display text-2xl font-extrabold text-ink sm:text-3xl">
            <HeadlineDot text={ob.successTitle} />
          </h1>
          <p className="text-base text-ink-muted">{ob.successSub}</p>
        </Glass>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <Glass variant="frost" diaryLines className="flex flex-col gap-6 p-6 sm:p-8">
        {/* Top bar: Step counter + Skip */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="eyebrow">{ob.eyebrow}</span>
            <span className="rounded-full border border-ink/15 bg-blue-soft px-3 py-0.5 text-xs font-semibold tabular-nums text-ink">
              {ob.stepOf} {step} / 3
            </span>
          </div>

          <Button variant="ghost" size="sm" onClick={handleSkip}>
            {ob.skip}
          </Button>
        </div>

        {/* Blue Progress Bar */}
        <div
          role="progressbar"
          aria-valuenow={step}
          aria-valuemin={1}
          aria-valuemax={3}
          aria-label={`${ob.stepOf} ${step} / 3`}
          className="h-2.5 w-full overflow-hidden rounded-full border border-ink/12 bg-blue-soft/80"
        >
          <motion.div
            className="h-full rounded-full bg-blue"
            initial={false}
            animate={{ width: `${(step / 3) * 100}%` }}
            transition={
              prefersReduced
                ? { duration: 0 }
                : { type: "spring", stiffness: 280, damping: 28 }
            }
          />
        </div>

        {/* Animated Step Content */}
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={step}
            initial={
              prefersReduced
                ? { opacity: 1 }
                : { opacity: 0, x: direction * 20 }
            }
            animate={{ opacity: 1, x: 0 }}
            exit={
              prefersReduced
                ? { opacity: 1 }
                : { opacity: 0, x: direction * -20 }
            }
            transition={
              prefersReduced
                ? { duration: 0 }
                : { duration: 0.22, ease: [0.22, 1, 0.36, 1] }
            }
          >
            {step === 1 && <StepLanguage />}
            {step === 2 && <StepLocation />}
            {step === 3 && <StepCrop />}
          </motion.div>
        </AnimatePresence>

        {/* Wizard Navigation Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ink/12 pt-4">
          {step > 1 ? (
            <Button
              variant="secondary"
              showDot={false}
              onClick={() => goToStep((step - 1) as WizardStep)}
            >
              <ArrowLeft className="mr-1.5 inline h-4 w-4" strokeWidth={1.5} />
              {ob.back}
            </Button>
          ) : (
            <span />
          )}

          {step < 3 ? (
            <Button
              variant="primary"
              onClick={() => goToStep((step + 1) as WizardStep)}
            >
              {ob.next}
              <ArrowRight className="ml-1.5 inline h-4 w-4" strokeWidth={1.5} />
            </Button>
          ) : (
            <Button variant="primary" onClick={handleFinish}>
              {ob.finish}
              <ArrowRight className="ml-1.5 inline h-4 w-4" strokeWidth={1.5} />
            </Button>
          )}
        </div>
      </Glass>
    </div>
  );
}
