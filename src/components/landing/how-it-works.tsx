"use client";

import * as React from "react";
import {
  Calculator,
  Camera,
  CloudSun,
  Gauge,
  Keyboard,
  Mic,
  ShieldCheck,
  Sprout,
  TrendingUp,
  Wheat,
} from "lucide-react";
import {
  AnimatePresence,
  motion,
  useInView,
  useReducedMotion,
} from "motion/react";
import { useI18n } from "@/i18n/i18n-context";
import { cn } from "@/lib/utils";
import { SectionHeader } from "@/components/ui/section-header";
import { springTransition } from "@/components/motion";

type BranchId = "sell" | "plan" | "protect";

const BRANCH_ORDER: readonly BranchId[] = ["sell", "plan", "protect"];

const COORD = {
  width: 1200,
  height: 440,
  root: { x: 98, y: 220 },
  hub: { x: 320, y: 220 },
  step1X: 570,
  step2X: 810,
  resultX: 1055,
  y: {
    sell: 78,
    plan: 220,
    protect: 362,
  },
} as const;

function pctLeft(x: number): string {
  return `${((x / COORD.width) * 100).toFixed(3)}%`;
}

function pctTop(y: number): string {
  return `${((y / COORD.height) * 100).toFixed(3)}%`;
}

function buildStemPath(): string {
  return `M ${COORD.root.x} ${COORD.root.y} L ${COORD.hub.x} ${COORD.hub.y}`;
}

function buildBranchPath(branch: BranchId): string {
  const targetY = COORD.y[branch];
  const { hub, step1X, step2X, resultX } = COORD;
  const midX = (hub.x + step1X) / 2;
  return `M ${hub.x} ${hub.y} C ${midX} ${hub.y}, ${midX} ${targetY}, ${step1X} ${targetY} L ${step2X} ${targetY} L ${resultX} ${targetY}`;
}

function buildActiveFullPath(branch: BranchId): string {
  const targetY = COORD.y[branch];
  const { root, hub, step1X, step2X, resultX } = COORD;
  const midX = (hub.x + step1X) / 2;
  return `M ${root.x} ${root.y} L ${hub.x} ${hub.y} C ${midX} ${hub.y}, ${midX} ${targetY}, ${step1X} ${targetY} L ${step2X} ${targetY} L ${resultX} ${targetY}`;
}

export function HowItWorksSection() {
  const { t } = useI18n();
  const hw = t.landingPage.howItWorks;
  const prefersReduced = useReducedMotion();

  const sectionRef = React.useRef<HTMLElement | null>(null);
  const inView = useInView(sectionRef, { amount: 0.2 });

  const [activeBranch, setActiveBranch] = React.useState<BranchId>("sell");
  const [interactionPaused, setInteractionPaused] = React.useState(false);
  const [liteMode, setLiteMode] = React.useState(false);
  const tabRefs = React.useRef<Array<HTMLButtonElement | null>>([]);
  const activePathRef = React.useRef<SVGPathElement | null>(null);
  const travellingDotRef = React.useRef<SVGCircleElement | null>(null);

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

  // Autoplay: rotate branch every 5s while visible & idle; disabled under reduced motion
  React.useEffect(() => {
    if (disableMotion || !inView || interactionPaused) {
      return;
    }
    const timer = window.setInterval(() => {
      setActiveBranch((prev) => {
        const nextIdx = (BRANCH_ORDER.indexOf(prev) + 1) % BRANCH_ORDER.length;
        return BRANCH_ORDER[nextIdx];
      });
    }, 5000);
    return () => window.clearInterval(timer);
  }, [disableMotion, inView, interactionPaused]);

  // Animate tiny lime travelling dot smoothly along active composite path
  React.useEffect(() => {
    const dot = travellingDotRef.current;
    const path = activePathRef.current;
    if (!dot || !path) return;

    if (disableMotion || !inView) {
      const total = path.getTotalLength();
      const endPt = path.getPointAtLength(total);
      dot.setAttribute("cx", endPt.x.toFixed(1));
      dot.setAttribute("cy", endPt.y.toFixed(1));
      return;
    }

    let rafId = 0;
    const durationMs = 3200;
    const startTs = performance.now();

    const tick = (now: number) => {
      const pathEl = activePathRef.current;
      const dotEl = travellingDotRef.current;
      if (!pathEl || !dotEl) return;
      const totalLen = pathEl.getTotalLength();
      const progress = ((now - startTs) % durationMs) / durationMs;
      const pt = pathEl.getPointAtLength(progress * totalLen);
      dotEl.setAttribute("cx", pt.x.toFixed(1));
      dotEl.setAttribute("cy", pt.y.toFixed(1));
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [activeBranch, disableMotion, inView]);

  const branches = React.useMemo(
    () => ({
      sell: {
        id: "sell" as const,
        tabLabel: hw.tabSell,
        node1: { label: hw.sellNode1, Icon: TrendingUp },
        node2: { label: hw.sellNode2, Icon: Calculator },
        result: hw.sellResult,
        caption: hw.sellCaption,
      },
      plan: {
        id: "plan" as const,
        tabLabel: hw.tabPlan,
        node1: { label: hw.planNode1, Icon: Sprout },
        node2: { label: hw.planNode2, Icon: Gauge },
        result: hw.planResult,
        caption: hw.planCaption,
      },
      protect: {
        id: "protect" as const,
        tabLabel: hw.tabProtect,
        node1: { label: hw.protectNode1, Icon: CloudSun },
        node2: { label: hw.protectNode2, Icon: ShieldCheck },
        result: hw.protectResult,
        caption: hw.protectCaption,
      },
    }),
    [hw]
  );

  const currentBranch = branches[activeBranch];

  const handleTabKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    idx: number
  ) => {
    let nextIdx = -1;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      nextIdx = (idx + 1) % BRANCH_ORDER.length;
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      nextIdx = (idx - 1 + BRANCH_ORDER.length) % BRANCH_ORDER.length;
    } else if (e.key === "Home") {
      nextIdx = 0;
    } else if (e.key === "End") {
      nextIdx = BRANCH_ORDER.length - 1;
    }
    if (nextIdx >= 0) {
      e.preventDefault();
      setActiveBranch(BRANCH_ORDER[nextIdx]);
      tabRefs.current[nextIdx]?.focus();
    }
  };

  return (
    <section
      ref={sectionRef}
      id="how-it-works"
      aria-labelledby="how-it-works-heading"
      onMouseEnter={() => setInteractionPaused(true)}
      onMouseLeave={() => setInteractionPaused(false)}
      onFocusCapture={() => setInteractionPaused(true)}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setInteractionPaused(false);
        }
      }}
      onTouchStart={() => setInteractionPaused(true)}
      className="landing-section w-full py-12 sm:py-16 lg:py-20"
    >
      <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-8 px-4 sm:px-6">
        <SectionHeader
          eyebrow={hw.eyebrow}
          title={hw.title}
          sub={hw.subtitle}
          headingId="how-it-works-heading"
          align="center"
        />

        {/* Branch Selector Segmented Control */}
        <div className="flex justify-center">
          <div
            role="tablist"
            aria-label={hw.eyebrow}
            data-testid="how-branch-tablist"
            className="inline-flex items-center gap-1 rounded-full border border-ink/15 bg-white/85 p-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.95)]"
          >
            {BRANCH_ORDER.map((id, idx) => {
              const selected = activeBranch === id;
              return (
                <button
                  key={id}
                  ref={(el) => {
                    tabRefs.current[idx] = el;
                  }}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  tabIndex={selected ? 0 : -1}
                  data-testid={`how-branch-tab-${id}`}
                  onClick={() => setActiveBranch(id)}
                  onKeyDown={(e) => handleTabKeyDown(e, idx)}
                  className={cn(
                    "relative inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full px-5 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink",
                    selected ? "text-ink" : "text-ink-muted hover:text-ink"
                  )}
                >
                  {selected && (
                    <motion.span
                      layoutId="how-branch-pill"
                      transition={springTransition(prefersReduced, "snappy")}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-full border border-ink/20 bg-blue shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]"
                    />
                  )}
                  <span className="relative z-10">{branches[id].tabLabel}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* DESKTOP & TABLET (>= 768px): Shared 1200x440 Coordinate System */}
        <div
          role="region"
          aria-label={hw.diagramAriaLabel}
          data-testid="how-desktop-diagram"
          className="relative mx-auto hidden w-full max-w-[1200px] md:block"
        >
          <div className="relative aspect-[1200/440] w-full">
            {/* Base & Active SVG Cubic Bezier Connectors + Travelling Lime Dot */}
            <svg
              viewBox={`0 0 ${COORD.width} ${COORD.height}`}
              preserveAspectRatio="none"
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
            >
              {/* Base stem + 3 branches (1.5px ink at 25%) */}
              <path
                d={buildStemPath()}
                fill="none"
                stroke="rgba(8,9,11,0.25)"
                strokeWidth="1.5"
              />
              {BRANCH_ORDER.map((id) => (
                <path
                  key={id}
                  d={buildBranchPath(id)}
                  fill="none"
                  stroke="rgba(8,9,11,0.25)"
                  strokeWidth="1.5"
                  opacity={activeBranch === id ? 0.35 : 0.25}
                />
              ))}

              {/* Active branch path draws in (stroke-dashoffset via motion pathLength) */}
              <motion.path
                ref={activePathRef}
                key={activeBranch}
                d={buildActiveFullPath(activeBranch)}
                fill="none"
                stroke="#08090B"
                strokeOpacity="0.72"
                strokeWidth="2"
                strokeLinecap="round"
                initial={{ pathLength: disableMotion ? 1 : 0 }}
                animate={{ pathLength: 1 }}
                transition={{
                  duration: disableMotion ? 0 : 0.72,
                  ease: [0.22, 1, 0.36, 1],
                }}
              />
            </svg>

            {/* Single tiny lime dot overlay travelling visibly across active path */}
            <svg
              viewBox={`0 0 ${COORD.width} ${COORD.height}`}
              preserveAspectRatio="none"
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-20 h-full w-full overflow-visible"
            >
              <circle
                ref={travellingDotRef}
                data-testid="how-travelling-dot"
                r="5.5"
                cx={COORD.resultX}
                cy={COORD.y[activeBranch]}
                fill="#CDF22B"
                stroke="#08090B"
                strokeWidth="1.5"
              />
            </svg>

            {/* ROOT Node: Ask (Voice · Text · Photo) */}
            <div
              data-testid="how-node-root"
              aria-label={`${hw.rootLabel}: ${hw.rootChannels}`}
              style={{ left: pctLeft(COORD.root.x), top: pctTop(COORD.root.y) }}
              className="glass-solid-frost absolute z-10 flex w-[112px] -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1 rounded-[20px] px-2.5 py-2 text-center lg:w-[144px] lg:px-3.5 lg:py-2.5"
            >
              <div className="flex items-center gap-1.5 text-ink" aria-hidden="true">
                <Mic className="h-3.5 w-3.5 lg:h-4 lg:w-4" strokeWidth={1.6} />
                <Keyboard className="h-3.5 w-3.5 lg:h-4 lg:w-4" strokeWidth={1.6} />
                <Camera className="h-3.5 w-3.5 lg:h-4 lg:w-4" strokeWidth={1.6} />
              </div>
              <p className="text-xs font-bold text-ink lg:text-sm">
                {hw.rootLabel}
              </p>
              <p className="text-[10px] leading-tight text-ink-muted lg:text-[11px]">
                {hw.rootChannels}
              </p>
            </div>

            {/* HUB Node: Wheat-ear + FarmerDiary (Blue fill) */}
            <div
              data-testid="how-node-hub"
              aria-label={hw.hubLabel}
              style={{ left: pctLeft(COORD.hub.x), top: pctTop(COORD.hub.y) }}
              className="absolute z-10 flex w-[116px] -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1 rounded-[22px] border border-ink/25 bg-blue px-3 py-2.5 text-center text-ink shadow-[0_12px_28px_-14px_rgba(8,9,11,0.2)] lg:w-[146px] lg:px-4 lg:py-3"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full border border-ink/15 bg-white/80 lg:h-8 lg:w-8">
                <Wheat className="h-4 w-4 text-ink" strokeWidth={1.7} aria-hidden="true" />
              </span>
              <span
                lang="en"
                style={{
                  fontFamily:
                    "var(--font-bricolage), var(--font-inter-tight), system-ui, sans-serif",
                  letterSpacing: "-0.02em",
                }}
                className="text-xs font-extrabold text-ink lg:text-sm"
              >
                {hw.hubLabel}
              </span>
            </div>

            {/* 3 Branches x (Node 1, Node 2, Result) */}
            {BRANCH_ORDER.map((id) => {
              const b = branches[id];
              const isActive = activeBranch === id;
              const yPos = pctTop(COORD.y[id]);
              const Icon1 = b.node1.Icon;
              const Icon2 = b.node2.Icon;

              return (
                <React.Fragment key={id}>
                  <button
                    type="button"
                    data-testid={`how-node-${id}-1`}
                    aria-label={`${b.tabLabel}: ${b.node1.label}`}
                    onClick={() => setActiveBranch(id)}
                    style={{ left: pctLeft(COORD.step1X), top: yPos }}
                    className={cn(
                      "glass-solid-frost absolute z-10 flex w-[112px] -translate-x-1/2 -translate-y-1/2 cursor-pointer flex-col items-center gap-1 rounded-[18px] px-2 py-2 text-center transition-opacity duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink lg:w-[144px] lg:px-3 lg:py-2.5",
                      isActive ? "opacity-100" : "opacity-25 hover:opacity-65"
                    )}
                  >
                    <Icon1
                      className="h-4 w-4 text-ink"
                      strokeWidth={1.6}
                      aria-hidden="true"
                    />
                    <span className="text-[11px] leading-tight font-semibold text-ink lg:text-xs">
                      {b.node1.label}
                    </span>
                  </button>

                  <button
                    type="button"
                    data-testid={`how-node-${id}-2`}
                    aria-label={`${b.tabLabel}: ${b.node2.label}`}
                    onClick={() => setActiveBranch(id)}
                    style={{ left: pctLeft(COORD.step2X), top: yPos }}
                    className={cn(
                      "glass-solid-frost absolute z-10 flex w-[112px] -translate-x-1/2 -translate-y-1/2 cursor-pointer flex-col items-center gap-1 rounded-[18px] px-2 py-2 text-center transition-opacity duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink lg:w-[144px] lg:px-3 lg:py-2.5",
                      isActive ? "opacity-100" : "opacity-25 hover:opacity-65"
                    )}
                  >
                    <Icon2
                      className="h-4 w-4 text-ink"
                      strokeWidth={1.6}
                      aria-hidden="true"
                    />
                    <span className="text-[11px] leading-tight font-semibold text-ink lg:text-xs">
                      {b.node2.label}
                    </span>
                  </button>

                  <button
                    type="button"
                    data-testid={`how-node-${id}-result`}
                    aria-label={`${b.tabLabel}: ${b.result}`}
                    onClick={() => setActiveBranch(id)}
                    style={{ left: pctLeft(COORD.resultX), top: yPos }}
                    className={cn(
                      "absolute z-10 flex w-[124px] -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center rounded-[18px] border border-ink/35 bg-blue-soft px-2.5 py-2 text-center text-[11px] leading-tight font-bold text-ink shadow-[0_8px_20px_-12px_rgba(8,9,11,0.18)] transition-opacity duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink lg:w-[162px] lg:px-3.5 lg:py-2.5 lg:text-xs",
                      isActive ? "opacity-100" : "opacity-25 hover:opacity-65"
                    )}
                  >
                    {b.result}
                  </button>
                </React.Fragment>
              );
            })}
          </div>
        </div>

        {/* MOBILE (< 768px): Vertical Tree + 3-Step Active Stepper */}
        <div
          data-testid="how-mobile-stepper"
          className="mx-auto flex w-full max-w-sm flex-col items-center md:hidden"
        >
          {/* Root: Ask */}
          <div className="glass-solid-frost flex w-full items-center justify-between gap-3 rounded-[20px] px-4 py-3">
            <div className="flex flex-col">
              <span className="text-sm font-bold text-ink">{hw.rootLabel}</span>
              <span className="text-xs text-ink-muted">{hw.rootChannels}</span>
            </div>
            <div className="flex items-center gap-2 text-ink" aria-hidden="true">
              <Mic className="h-4 w-4" strokeWidth={1.6} />
              <Keyboard className="h-4 w-4" strokeWidth={1.6} />
              <Camera className="h-4 w-4" strokeWidth={1.6} />
            </div>
          </div>

          <div aria-hidden="true" className="h-5 w-[1.5px] bg-ink/25" />

          {/* Hub: FarmerDiary */}
          <div className="flex w-full items-center justify-center gap-2.5 rounded-[20px] border border-ink/25 bg-blue px-4 py-3 text-ink">
            <span className="flex h-7 w-7 items-center justify-center rounded-full border border-ink/15 bg-white/80">
              <Wheat className="h-4 w-4 text-ink" strokeWidth={1.7} aria-hidden="true" />
            </span>
            <span
              lang="en"
              style={{
                fontFamily:
                  "var(--font-bricolage), var(--font-inter-tight), system-ui, sans-serif",
                letterSpacing: "-0.02em",
              }}
              className="text-sm font-extrabold text-ink"
            >
              {hw.hubLabel}
            </span>
          </div>

          <div aria-hidden="true" className="h-5 w-[1.5px] bg-ink/25" />

          {/* Active Branch 3-Step Vertical Stepper with connecting rail + travelling dot */}
          <div className="relative flex w-full flex-col gap-4 pl-7">
            <div
              aria-hidden="true"
              className="absolute top-4 bottom-4 left-3 w-[1.5px] bg-ink/30"
            >
              <motion.span
                animate={
                  disableMotion || !inView ? { y: 0 } : { y: [0, 128, 0] }
                }
                transition={
                  disableMotion || !inView
                    ? { duration: 0 }
                    : { duration: 3.2, repeat: Infinity, ease: "easeInOut" }
                }
                className="absolute -top-1 -left-[5px] block h-3 w-3 rounded-full border border-ink bg-lime"
              />
            </div>

            {(() => {
              const Icon1 = currentBranch.node1.Icon;
              const Icon2 = currentBranch.node2.Icon;
              return (
                <>
                  <div className="glass-solid-frost flex items-center gap-3 rounded-[18px] px-4 py-3">
                    <Icon1 className="h-4 w-4 shrink-0 text-ink" strokeWidth={1.6} aria-hidden="true" />
                    <span className="text-sm font-semibold text-ink">
                      {currentBranch.node1.label}
                    </span>
                  </div>

                  <div className="glass-solid-frost flex items-center gap-3 rounded-[18px] px-4 py-3">
                    <Icon2 className="h-4 w-4 shrink-0 text-ink" strokeWidth={1.6} aria-hidden="true" />
                    <span className="text-sm font-semibold text-ink">
                      {currentBranch.node2.label}
                    </span>
                  </div>

                  <div className="rounded-[18px] border border-ink/35 bg-blue-soft px-4 py-3 text-sm font-bold text-ink">
                    {currentBranch.result}
                  </div>
                </>
              );
            })()}
          </div>
        </div>

        {/* One crossfading caption line under the diagram */}
        <div className="flex min-h-[2.5rem] items-center justify-center px-2 text-center">
          <AnimatePresence mode="wait">
            <motion.p
              key={activeBranch}
              data-testid="how-branch-caption"
              initial={disableMotion ? false : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={disableMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
              transition={{ duration: disableMotion ? 0 : 0.22 }}
              className="max-w-xl text-sm font-medium text-ink-muted sm:text-base"
            >
              {currentBranch.caption}
            </motion.p>
          </AnimatePresence>
        </div>

        {/* Screen-reader accessible text alternative for the flow diagram */}
        <ol className="sr-only">
          {BRANCH_ORDER.map((id) => {
            const b = branches[id];
            return (
              <li key={id}>
                {hw.rootLabel} ({hw.rootChannels}) -&gt; {hw.hubLabel} -&gt;{" "}
                {b.tabLabel}: {b.node1.label} -&gt; {b.node2.label} -&gt;{" "}
                {b.result}
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
