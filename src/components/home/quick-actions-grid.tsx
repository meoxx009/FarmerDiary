"use client";

import Link from "next/link";
import {
  BookOpen,
  Calculator,
  CalendarRange,
  Leaf,
  Warehouse,
} from "lucide-react";
import type { TranslationDictionary } from "@/i18n/types";
import { Glass } from "@/components/ui";

export function QuickActionsGrid({ t }: { t: TranslationDictionary }) {
  const q = t.homeDashboard.quickActions;

  const actions = [
    { href: "/planner", icon: CalendarRange, title: q.planner, sub: q.plannerSub },
    { href: "/profit", icon: Calculator, title: q.profit, sub: q.profitSub },
    { href: "/disease", icon: Leaf, title: q.disease, sub: q.diseaseSub },
    { href: "/warehouse", icon: Warehouse, title: q.warehouse, sub: q.warehouseSub },
    { href: "/diary", icon: BookOpen, title: q.diary, sub: q.diarySub },
  ] as const;

  return (
    <Glass
      variant="frost"
      className="flex h-full flex-col gap-4 p-5 sm:p-6 lg:col-span-6"
    >
      <p className="eyebrow">{q.eyebrow}</p>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-2">
        {actions.map((act) => {
          const Icon = act.icon;
          return (
            <Link
              key={act.href}
              href={act.href}
              className="group block rounded-[24px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-ivory"
            >
              <Glass
                variant="clear"
                className="flex min-h-[96px] flex-col justify-between gap-2 p-4 transition-transform duration-150 group-hover:-translate-y-0.5"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-full border border-ink/12 bg-blue-soft">
                  <Icon className="h-4 w-4 text-ink" strokeWidth={1.5} />
                </span>
                <div>
                  <p className="font-display text-base font-extrabold text-ink">
                    {act.title}
                  </p>
                  <p className="text-xs text-ink-muted">{act.sub}</p>
                </div>
              </Glass>
            </Link>
          );
        })}
      </div>
    </Glass>
  );
}
