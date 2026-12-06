"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { Check } from "lucide-react";
import { useI18n } from "@/i18n/i18n-context";
import { TodaySync } from "@/hooks/use-today";
import { PageTransition } from "@/components/motion";
import { PwaRegister } from "./pwa-register";

const LandingNavbar = dynamic(
  () => import("@/components/landing/landing-navbar").then((m) => m.LandingNavbar)
);
const AppHeader = dynamic(
  () => import("./app-header").then((m) => m.AppHeader)
);
const DesktopRail = dynamic(
  () => import("./desktop-rail").then((m) => m.DesktopRail)
);
const MobileBottomNav = dynamic(
  () => import("./mobile-bottom-nav").then((m) => m.MobileBottomNav),
  { ssr: false }
);
const FloatingChatButton = dynamic(
  () => import("./floating-chat-button").then((m) => m.FloatingChatButton),
  { ssr: false }
);
const OfflineDetector = dynamic(
  () => import("./offline-detector").then((m) => m.OfflineDetector),
  { ssr: false }
);

const AUTH_ROUTES = new Set([
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
  "/auth/consent",
]);

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { t } = useI18n();
  const [logoutToastVisible, setLogoutToastVisible] = React.useState(false);

  React.useEffect(() => {
    const consumeToastFlag = () => {
      try {
        if (window.sessionStorage.getItem("fd-logout-toast") === "1") {
          window.sessionStorage.removeItem("fd-logout-toast");
          setLogoutToastVisible(true);
        }
      } catch {
        // Ignore storage restrictions
      }
    };
    consumeToastFlag();
    window.addEventListener("fd-logout-toast", consumeToastFlag);
    return () => window.removeEventListener("fd-logout-toast", consumeToastFlag);
  }, [pathname]);

  React.useEffect(() => {
    if (!logoutToastVisible) return;
    const id = window.setTimeout(() => setLogoutToastVisible(false), 4500);
    return () => window.clearTimeout(id);
  }, [logoutToastVisible]);

  if (pathname === "/design") {
    return <>{children}</>;
  }

  if (AUTH_ROUTES.has(pathname)) {
    return (
      <>
        {children}
        <PwaRegister />
        <TodaySync />
      </>
    );
  }

  const isLanding = pathname === "/";
  const isPublicLayout =
    isLanding || pathname === "/privacy" || pathname === "/terms";

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:border focus:border-ink focus:bg-lime focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-ink"
      >
        {t.nav.skipToContent}
      </a>

      {isPublicLayout ? <LandingNavbar /> : <AppHeader />}
      <OfflineDetector />

      <div
        className={
          isPublicLayout
            ? "flex w-full flex-1 flex-col"
            : "mx-auto flex w-full max-w-7xl flex-1 gap-6 px-3 pt-4 pb-28 sm:px-6 lg:pb-12"
        }
      >
        {!isPublicLayout && <DesktopRail />}
        <main id="main-content" className="min-w-0 flex-1">
          <PageTransition key={pathname}>{children}</PageTransition>
        </main>
      </div>

      {!isPublicLayout && <MobileBottomNav />}
      <FloatingChatButton />
      <PwaRegister />
      <TodaySync />
      {logoutToastVisible && (
        <div
          role="status"
          aria-live="polite"
          data-testid="local-logout-toast"
          className="glass-ink fixed bottom-24 left-1/2 z-[80] flex -translate-x-1/2 items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white shadow-lg sm:bottom-6"
        >
          <Check className="h-4 w-4 text-lime" strokeWidth={2} />
          <span>{t.settings.localLogoutToast}</span>
        </div>
      )}
    </div>
  );
}
