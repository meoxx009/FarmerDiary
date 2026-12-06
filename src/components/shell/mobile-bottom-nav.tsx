"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, useReducedMotion } from "motion/react";
import { useI18n } from "@/i18n/i18n-context";
import { cn } from "@/lib/utils";
import { Glass } from "@/components/ui/glass";
import { PRIMARY_NAV_ITEMS } from "./nav-items";

export function MobileBottomNav() {
  const pathname = usePathname();
  const { t } = useI18n();
  const prefersReduced = useReducedMotion();

  return (
    <nav
      aria-label={t.nav.home}
      className="fixed inset-x-3 bottom-3 z-30 lg:hidden print:hidden"
    >
      <Glass
        variant="clear"
        refractionEdge
        pill
        className="mx-auto flex max-w-md items-center justify-between gap-1 p-1.5"
      >
        {PRIMARY_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = pathname === item.href;

          return (
            <Link
              key={item.id}
              href={item.href}
              prefetch
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "relative flex min-h-[46px] flex-1 flex-col items-center justify-center gap-0.5 rounded-full px-1 py-1 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink",
                isActive ? "text-ink" : "text-ink-muted hover:text-ink"
              )}
            >
              {isActive && (
                <motion.span
                  layoutId="mobile-nav-indicator"
                  transition={
                    prefersReduced
                      ? { duration: 0 }
                      : { type: "spring", stiffness: 380, damping: 28, mass: 0.7 }
                  }
                  aria-hidden="true"
                  className="absolute inset-0 rounded-full border border-ink/20 bg-blue shadow-[inset_0_1px_0_rgba(255,255,255,0.75)]"
                />
              )}

              <motion.span
                animate={
                  isActive && !prefersReduced
                    ? { y: [0, -3, 0], scale: [1, 1.12, 1] }
                    : { y: 0, scale: 1 }
                }
                transition={{ type: "spring", stiffness: 450, damping: 18 }}
                className="relative z-10 flex items-center justify-center"
              >
                <Icon className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              </motion.span>

              <span className="relative z-10 truncate max-w-[60px]">
                {t.nav[item.id]}
              </span>
            </Link>
          );
        })}
      </Glass>
    </nav>
  );
}
