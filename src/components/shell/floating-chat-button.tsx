"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MessageCircle } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useI18n } from "@/i18n/i18n-context";
import { LiquidBlob } from "@/components/motion";

const HIDDEN_ROUTES = new Set([
  "/",
  "/chat",
  "/start",
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
  "/auth/consent",
  "/privacy",
  "/terms",
]);

export function FloatingChatButton() {
  const pathname = usePathname();
  const { t } = useI18n();
  const prefersReduced = useReducedMotion();
  const [hovered, setHovered] = React.useState(false);

  if (HIDDEN_ROUTES.has(pathname)) {
    return null;
  }

  return (
    <motion.div
      initial={false}
      animate={
        prefersReduced
          ? undefined
          : {
              scale: [1, 1.045, 1],
            }
      }
      transition={
        prefersReduced
          ? undefined
          : {
              duration: 3.4,
              repeat: Infinity,
              ease: "easeInOut",
            }
      }
      className="fixed right-4 bottom-24 z-30 lg:right-6 lg:bottom-6 print:hidden"
    >
      <Link
        href="/chat"
        aria-label={t.nav.floatingChatAria}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        className="group relative flex h-14 w-14 items-center justify-center overflow-hidden rounded-full border border-ink bg-lime text-ink shadow-[0_12px_30px_-10px_rgba(8,9,11,0.3)] transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-ivory"
      >
        {hovered && !prefersReduced && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-3 opacity-55"
          >
            <LiquidBlob tone="blue-soft" className="h-full w-full" />
          </span>
        )}
        <MessageCircle
          className="relative z-10 h-6 w-6 text-ink"
          strokeWidth={1.5}
          aria-hidden="true"
        />
      </Link>
    </motion.div>
  );
}
