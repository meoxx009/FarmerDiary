"use client";

import * as React from "react";
import Link from "next/link";
import {
  BookOpen,
  Calculator,
  CalendarRange,
  MessageCircle,
  Sprout,
  TrendingUp,
  Warehouse,
  type LucideIcon,
} from "lucide-react";
import { useReducedMotion } from "motion/react";
import { useI18n } from "@/i18n/i18n-context";
import { cn } from "@/lib/utils";
import { SectionHeader } from "@/components/ui/section-header";

interface FeatureItemConfig {
  id: string;
  nextPath: string;
  Icon: LucideIcon;
  wider: boolean;
  colClass: string;
  microClass: string;
  titleKey:
    | "mandiTitle"
    | "profitTitle"
    | "plannerTitle"
    | "diaryTitle"
    | "diseaseTitle"
    | "warehouseTitle"
    | "chatTitle";
  descKey:
    | "mandiDesc"
    | "profitDesc"
    | "plannerDesc"
    | "diaryDesc"
    | "diseaseDesc"
    | "warehouseDesc"
    | "chatDesc";
}

const FEATURES: readonly FeatureItemConfig[] = [
  {
    id: "mandi",
    nextPath: "/prices",
    Icon: TrendingUp,
    wider: false,
    colClass: "md:col-span-3 lg:col-span-2",
    microClass: "group-hover:-translate-y-0.5 group-hover:translate-x-0.5",
    titleKey: "mandiTitle",
    descKey: "mandiDesc",
  },
  {
    id: "profit",
    nextPath: "/profit",
    Icon: Calculator,
    wider: false,
    colClass: "md:col-span-3 lg:col-span-2",
    microClass: "group-hover:scale-110 group-hover:-rotate-3",
    titleKey: "profitTitle",
    descKey: "profitDesc",
  },
  {
    id: "planner",
    nextPath: "/planner",
    Icon: CalendarRange,
    wider: true,
    colClass: "md:col-span-6 lg:col-span-4",
    microClass: "group-hover:scale-110 group-hover:rotate-3",
    titleKey: "plannerTitle",
    descKey: "plannerDesc",
  },
  {
    id: "diary",
    nextPath: "/diary",
    Icon: BookOpen,
    wider: false,
    colClass: "md:col-span-3 lg:col-span-2",
    microClass: "group-hover:-rotate-6 group-hover:scale-105",
    titleKey: "diaryTitle",
    descKey: "diaryDesc",
  },
  {
    id: "disease",
    nextPath: "/disease",
    Icon: Sprout,
    wider: false,
    colClass: "md:col-span-3 lg:col-span-3",
    microClass: "group-hover:-translate-y-1 group-hover:scale-110",
    titleKey: "diseaseTitle",
    descKey: "diseaseDesc",
  },
  {
    id: "warehouse",
    nextPath: "/warehouse",
    Icon: Warehouse,
    wider: false,
    colClass: "md:col-span-2 lg:col-span-3",
    microClass: "group-hover:scale-110",
    titleKey: "warehouseTitle",
    descKey: "warehouseDesc",
  },
  {
    id: "chat",
    nextPath: "/chat",
    Icon: MessageCircle,
    wider: true,
    colClass: "md:col-span-4 lg:col-span-4",
    microClass: "group-hover:-translate-y-0.5 group-hover:scale-110",
    titleKey: "chatTitle",
    descKey: "chatDesc",
  },
];

function FeatureBentoCard({
  item,
  title,
  description,
  disableMotion,
}: {
  item: FeatureItemConfig;
  title: string;
  description: string;
  disableMotion: boolean;
}) {
  const { Icon } = item;
  const [sheen, setSheen] = React.useState<{
    active: boolean;
    x: number;
    y: number;
  }>({ active: false, x: 50, y: 50 });

  const handlePointerMove = (e: React.PointerEvent<HTMLAnchorElement>) => {
    if (disableMotion || e.pointerType === "touch") return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100;
    const y = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100;
    setSheen({ active: true, x, y });
  };

  return (
    <Link
      href={`/signup?next=${encodeURIComponent(item.nextPath)}`}
      data-testid={`feature-card-${item.id}`}
      onPointerMove={handlePointerMove}
      onPointerLeave={() => setSheen((s) => ({ ...s, active: false }))}
      className={cn(
        "glass-solid-frost group relative flex flex-col justify-between gap-5 overflow-hidden rounded-[24px] p-6 text-ink transition-transform duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink",
        !disableMotion && "hover:-translate-y-1",
        item.colClass
      )}
    >
      {/* Pointer sheen highlight */}
      {!disableMotion && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-200"
          style={{
            opacity: sheen.active ? 1 : 0,
            background: `radial-gradient(240px circle at ${sheen.x}% ${sheen.y}%, rgba(168,201,200,0.28), transparent 72%)`,
          }}
        />
      )}

      {/* Large blue icon circle with hover micro-animation */}
      <span className="relative z-10 flex h-12 w-12 items-center justify-center rounded-full border border-blue bg-blue-soft/85 text-ink">
        <Icon
          className={cn(
            "h-5 w-5 text-ink transition-transform duration-200 ease-out",
            !disableMotion && item.microClass
          )}
          strokeWidth={1.65}
          aria-hidden="true"
        />
      </span>

      <div className="relative z-10 flex flex-col gap-1.5">
        <h3
          style={{
            fontFamily:
              "var(--font-bricolage), var(--font-inter-tight), var(--font-noto-devanagari), system-ui, sans-serif",
            letterSpacing: "-0.015em",
          }}
          className="text-lg leading-snug font-bold text-ink"
        >
          {title}
        </h3>
        <p className="text-sm leading-relaxed text-ink-muted">{description}</p>
      </div>
    </Link>
  );
}

export function FeaturesBentoSection() {
  const { t } = useI18n();
  const f = t.landingPage.features;
  const prefersReduced = useReducedMotion();
  const [liteMode, setLiteMode] = React.useState(false);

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

  return (
    <section
      id="features"
      aria-labelledby="features-heading"
      className="landing-section w-full py-12 sm:py-16 lg:py-20"
    >
      <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-8 px-4 sm:px-6">
        <SectionHeader
          eyebrow={f.eyebrow}
          title={f.title}
          sub={f.subtitle}
          headingId="features-heading"
          align="left"
        />

        {/* 4 + 3 bento grid with two wider cards (Planner & Assistant) */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-6 lg:grid-cols-10">
          {FEATURES.map((item) => (
            <FeatureBentoCard
              key={item.id}
              item={item}
              title={f[item.titleKey]}
              description={f[item.descKey]}
              disableMotion={disableMotion}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
