"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useI18n } from "@/i18n/i18n-context";
import { useAppStore } from "@/stores/app-store";
import { cn } from "@/lib/utils";
import { Glass } from "@/components/ui/glass";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { MORE_NAV_ITEMS, PRIMARY_NAV_ITEMS, type NavItemDef } from "./nav-items";

export function DesktopRail() {
  const pathname = usePathname();
  const { t } = useI18n();
  const prefersReduced = useReducedMotion();
  const collapsed = useAppStore((s) => s.sidebarCollapsed);
  const toggleCollapsed = useAppStore((s) => s.toggleSidebarCollapsed);

  const renderItem = (item: NavItemDef) => {
    const Icon = item.icon;
    const isActive = pathname === item.href;
    const label = t.nav[item.id];

    const linkNode = (
      <Link
        key={item.id}
        href={item.href}
        prefetch
        aria-current={isActive ? "page" : undefined}
        aria-label={collapsed ? label : undefined}
        className={cn(
          "relative flex min-h-[44px] items-center gap-3 rounded-full px-3 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink",
          collapsed && "justify-center px-0",
          isActive ? "text-ink" : "text-ink-muted hover:text-ink"
        )}
      >
        {isActive && (
          <motion.span
            layoutId="desktop-nav-indicator"
            transition={
              prefersReduced
                ? { duration: 0 }
                : { type: "spring", stiffness: 360, damping: 28, mass: 0.7 }
            }
            aria-hidden="true"
            className="absolute inset-0 rounded-full border border-ink/20 bg-blue shadow-[inset_0_1px_0_rgba(255,255,255,0.75)]"
          />
        )}

        <motion.span
          animate={
            isActive && !prefersReduced
              ? { y: [0, -2, 0], scale: [1, 1.1, 1] }
              : { y: 0, scale: 1 }
          }
          transition={{ type: "spring", stiffness: 420, damping: 18 }}
          className="relative z-10 flex shrink-0 items-center justify-center"
        >
          <Icon className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
        </motion.span>

        {!collapsed && <span className="relative z-10 truncate">{label}</span>}
      </Link>
    );

    if (collapsed) {
      return (
        <Tooltip key={item.id}>
          <TooltipTrigger asChild>{linkNode}</TooltipTrigger>
          <TooltipContent side="right">{label}</TooltipContent>
        </Tooltip>
      );
    }

    return linkNode;
  };

  return (
    <aside
      aria-label={t.nav.home}
      className={cn(
        "hidden lg:block lg:shrink-0 transition-[width] duration-200 print:hidden",
        collapsed ? "lg:w-[76px]" : "lg:w-[232px]"
      )}
    >
      <div className="sticky top-[84px]">
        <Glass variant="frost" refractionEdge className="flex flex-col gap-3 p-3">
          <div
            className={cn(
              "flex items-center",
              collapsed ? "justify-center" : "justify-end"
            )}
          >
            <button
              type="button"
              onClick={toggleCollapsed}
              aria-label={collapsed ? t.nav.expandRail : t.nav.collapseRail}
              className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-ink/12 bg-white/75 text-ink transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
            >
              {collapsed ? (
                <PanelLeftOpen className="h-4 w-4" strokeWidth={1.5} />
              ) : (
                <PanelLeftClose className="h-4 w-4" strokeWidth={1.5} />
              )}
            </button>
          </div>

          <nav className="flex flex-col gap-1">
            {PRIMARY_NAV_ITEMS.map(renderItem)}
          </nav>

          <div className="border-t border-ink/12 pt-2">
            <nav aria-label={t.nav.moreTitle} className="flex flex-col gap-1">
              {MORE_NAV_ITEMS.map(renderItem)}
            </nav>
          </div>
        </Glass>
      </div>
    </aside>
  );
}
