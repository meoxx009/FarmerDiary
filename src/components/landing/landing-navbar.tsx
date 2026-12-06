"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import { Menu, Wheat, X } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useI18n } from "@/i18n/i18n-context";
import { cn } from "@/lib/utils";
import { useAuthSession } from "@/lib/auth/use-auth-session";
import { useAppStore } from "@/stores/app-store";
import { springTransition } from "@/components/motion";

const SECTION_IDS = ["how-it-works", "features", "why-farmerdiary"] as const;

type SectionId = (typeof SECTION_IDS)[number];

const emptySubscribe = () => () => {};

export function LandingNavbar() {
  const pathname = usePathname();
  const { locale, setLocale, t } = useI18n();
  const prefersReduced = useReducedMotion();
  const auth = useAuthSession();
  const onboardingCompleted = useAppStore((s) => s.onboardingCompleted);
  const n = t.landingPage.nav;

  const mounted = React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [scrolled, setScrolled] = React.useState(false);
  const [hidden, setHidden] = React.useState(false);
  const [activeId, setActiveId] = React.useState<SectionId | null>(null);
  const lastScrollY = React.useRef(0);

  const signedIn = mounted && auth.status === "authenticated";
  const openAppHref = onboardingCompleted ? "/home" : "/start";

  // Stronger blur after 40px + hide-on-scroll-down / show-on-scroll-up
  React.useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 40);

      // Clear scroll-spy highlight when at the top Hero viewport
      if (y < 160) {
        setActiveId(null);
      }

      if (prefersReduced || mobileOpen) {
        setHidden(false);
        lastScrollY.current = y;
        return;
      }

      if (y <= 80) {
        setHidden(false);
      } else if (y > lastScrollY.current + 6) {
        setHidden(true);
      } else if (y < lastScrollY.current - 6) {
        setHidden(false);
      }
      lastScrollY.current = y;
    };

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [prefersReduced, mobileOpen]);

  // Scroll-spy for centre section links (inactive at page top)
  React.useEffect(() => {
    const elements = SECTION_IDS.map((id) => document.getElementById(id)).filter(
      (el): el is HTMLElement => el !== null
    );
    if (elements.length === 0 || typeof IntersectionObserver === "undefined") {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (window.scrollY < 160) {
          setActiveId(null);
          return;
        }
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort(
            (a, b) =>
              Math.abs(a.boundingClientRect.top) -
              Math.abs(b.boundingClientRect.top)
          );
        const topEntry = visible[0];
        if (topEntry?.target.id) {
          setActiveId(topEntry.target.id as SectionId);
        }
      },
      {
        rootMargin: "-25% 0px -55% 0px",
        threshold: [0.05, 0.25, 0.5],
      }
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  const navLinks: ReadonlyArray<{ id: SectionId; label: string }> = [
    { id: "how-it-works", label: n.howItWorks },
    { id: "features", label: n.features },
    { id: "why-farmerdiary", label: n.whyFarmerDiary },
  ];

  const handleAnchorClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    id: SectionId
  ) => {
    const target = document.getElementById(id);
    if (target) {
      e.preventDefault();
      target.scrollIntoView({
        behavior: prefersReduced ? "auto" : "smooth",
        block: "start",
      });
      if (window.history?.replaceState) {
        window.history.replaceState(null, "", `#${id}`);
      }
    }
    setActiveId(id);
    setMobileOpen(false);
  };

  return (
    <header
      className={cn(
        "sticky top-3 z-[var(--z-header)] px-3 transition-transform duration-300 ease-out sm:px-6 print:hidden",
        hidden ? "-translate-y-[120%]" : "translate-y-0"
      )}
    >
      <nav
        aria-label={t.brand.name}
        data-testid="landing-navbar"
        data-scrolled={scrolled ? "true" : "false"}
        className={cn(
          "glass-surface glass-refraction mx-auto flex min-h-[58px] max-w-[1200px] items-center justify-between gap-2 rounded-full px-3 py-1.5 transition-all duration-200 sm:px-5",
          scrolled ? "glass-navbar-scrolled" : "glass-frost"
        )}
      >
        {/* Left: Wheat-ear + FARMERDIARY (Bricolage 800) */}
        <Link
          href={pathname === "/" ? "#hero" : "/"}
          onClick={() => setActiveId(null)}
          className="flex min-h-[44px] shrink-0 items-center gap-2 rounded-full pr-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-ink/15 bg-blue-soft">
            <Wheat
              className="h-4 w-4 text-ink"
              strokeWidth={1.6}
              aria-hidden="true"
            />
          </span>
          <span
            lang="en"
            style={{
              fontFamily:
                "var(--font-bricolage), var(--font-inter-tight), system-ui, sans-serif",
              letterSpacing: "-0.02em",
            }}
            className="text-sm font-extrabold text-ink sm:text-base"
          >
            {t.brand.name}
          </span>
        </Link>

        {/* Centre: How it works · Features · Why FarmerDiary */}
        <ul className="hidden items-center gap-1 lg:flex">
          {navLinks.map((item) => {
            const isActive = activeId === item.id;
            return (
              <li key={item.id} className="relative">
                <a
                  href={pathname === "/" ? `#${item.id}` : `/#${item.id}`}
                  onClick={(e) => handleAnchorClick(e, item.id)}
                  className={cn(
                    "relative inline-flex min-h-[44px] items-center rounded-full px-3.5 py-2 text-sm font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink",
                    isActive ? "text-ink" : "text-ink-muted hover:text-ink"
                  )}
                >
                  <span>{item.label}</span>
                  {isActive && (
                    <motion.span
                      layoutId="landing-nav-spy"
                      transition={springTransition(prefersReduced, "snappy")}
                      aria-hidden="true"
                      className="absolute right-3.5 bottom-1.5 left-3.5 h-[3px] rounded-full bg-blue"
                    />
                  )}
                </a>
              </li>
            );
          })}
        </ul>

        {/* Right: Segmented हिं | EN + Ghost Log in + Lime Sign up (or Open app) */}
        <div className="flex items-center gap-1.5 sm:gap-2.5">
          {/* Segmented हिं | EN toggle */}
          <div
            role="group"
            aria-label={t.lang.toggleLabel}
            className="inline-flex min-h-[40px] items-center rounded-full border border-ink/15 bg-white/85 p-0.5"
          >
            <button
              type="button"
              data-testid="landing-lang-hi"
              onClick={() => setLocale("hi")}
              aria-pressed={locale === "hi"}
              className={cn(
                "min-h-[34px] cursor-pointer rounded-full px-2.5 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink",
                locale === "hi"
                  ? "bg-blue-soft text-ink"
                  : "text-ink-muted hover:text-ink"
              )}
            >
              हिं
            </button>
            <span
              aria-hidden="true"
              className="mx-0.5 h-3.5 w-px bg-ink/15"
            />
            <button
              type="button"
              data-testid="landing-lang-en"
              onClick={() => setLocale("en")}
              aria-pressed={locale === "en"}
              className={cn(
                "min-h-[34px] cursor-pointer rounded-full px-2.5 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink",
                locale === "en"
                  ? "bg-blue-soft text-ink"
                  : "text-ink-muted hover:text-ink"
              )}
            >
              EN
            </button>
          </div>

          {signedIn ? (
            <Link
              href={openAppHref}
              data-testid="landing-open-app"
              className="hidden min-h-[44px] shrink-0 items-center justify-center rounded-full border border-ink bg-lime px-4 py-2 text-sm font-bold text-ink transition-transform hover:brightness-[0.98] active:scale-[0.98] sm:inline-flex focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
            >
              {n.openApp}
            </Link>
          ) : (
            <div className="hidden items-center gap-1.5 sm:flex">
              <Link
                href="/login"
                data-testid="landing-login"
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-full px-3.5 py-2 text-sm font-semibold text-ink transition-colors hover:bg-white/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
              >
                {n.login}
              </Link>
              <Link
                href="/signup"
                data-testid="landing-signup"
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-full border border-ink bg-lime px-4 py-2 text-sm font-bold text-ink transition-transform hover:brightness-[0.98] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
              >
                {n.signup}
              </Link>
            </div>
          )}

          {/* Mobile Hamburger -> Portal Glass Bottom Sheet */}
          <Dialog.Root open={mobileOpen} onOpenChange={setMobileOpen}>
            <Dialog.Trigger asChild>
              <button
                type="button"
                data-testid="landing-mobile-menu-trigger"
                aria-label={n.menuAria}
                aria-expanded={mobileOpen}
                className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-ink/15 bg-white/85 text-ink transition-colors hover:bg-white lg:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
              >
                <Menu className="h-5 w-5" strokeWidth={1.6} />
              </button>
            </Dialog.Trigger>

            <Dialog.Portal>
              <Dialog.Overlay className="fixed inset-0 z-[55] bg-ink/25" />
              <Dialog.Content
                data-testid="landing-mobile-sheet"
                className="glass-popover fixed inset-x-3 bottom-3 z-[var(--z-popover)] flex max-h-[88dvh] flex-col gap-4 overflow-y-auto rounded-[24px] p-5 text-ink focus:outline-none"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full border border-ink/15 bg-blue-soft">
                      <Wheat className="h-4 w-4 text-ink" strokeWidth={1.6} />
                    </span>
                    <Dialog.Title
                      lang="en"
                      style={{
                        fontFamily:
                          "var(--font-bricolage), var(--font-inter-tight), system-ui, sans-serif",
                      }}
                      className="text-base font-extrabold text-ink"
                    >
                      {t.brand.name}
                    </Dialog.Title>
                  </div>
                  <Dialog.Close asChild>
                    <button
                      type="button"
                      aria-label={n.closeMenu}
                      className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-ink/15 bg-white text-ink hover:bg-blue-soft/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                    >
                      <X className="h-4 w-4" strokeWidth={1.6} />
                    </button>
                  </Dialog.Close>
                </div>

                <Dialog.Description className="sr-only">
                  {n.menuAria}
                </Dialog.Description>

                {/* Mobile Language Toggle */}
                <div
                  role="group"
                  aria-label={t.lang.toggleLabel}
                  className="grid grid-cols-2 rounded-full border border-ink/15 bg-white p-1"
                >
                  <button
                    type="button"
                    onClick={() => setLocale("hi")}
                    aria-pressed={locale === "hi"}
                    className={cn(
                      "min-h-[42px] cursor-pointer rounded-full text-sm font-bold transition-colors",
                      locale === "hi"
                        ? "bg-blue-soft text-ink"
                        : "text-ink-muted hover:text-ink"
                    )}
                  >
                    हिन्दी (हिं)
                  </button>
                  <button
                    type="button"
                    onClick={() => setLocale("en")}
                    aria-pressed={locale === "en"}
                    className={cn(
                      "min-h-[42px] cursor-pointer rounded-full text-sm font-bold transition-colors",
                      locale === "en"
                        ? "bg-blue-soft text-ink"
                        : "text-ink-muted hover:text-ink"
                    )}
                  >
                    English (EN)
                  </button>
                </div>

                <ul className="flex flex-col gap-1.5">
                  {navLinks.map((item) => (
                    <li key={item.id}>
                      <a
                        href={pathname === "/" ? `#${item.id}` : `/#${item.id}`}
                        onClick={(e) => handleAnchorClick(e, item.id)}
                        className={cn(
                          "flex min-h-[46px] items-center justify-between rounded-[18px] border px-4 py-2.5 text-base font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink",
                          activeId === item.id
                            ? "border-ink/25 bg-blue-soft/80 text-ink"
                            : "border-ink/10 bg-white text-ink hover:bg-blue-soft/40"
                        )}
                      >
                        <span>{item.label}</span>
                        {activeId === item.id && (
                          <span
                            aria-hidden="true"
                            className="h-2.5 w-2.5 rounded-full bg-blue ring-1 ring-ink/30"
                          />
                        )}
                      </a>
                    </li>
                  ))}
                </ul>

                {signedIn ? (
                  <Link
                    href={openAppHref}
                    onClick={() => setMobileOpen(false)}
                    className="inline-flex min-h-[48px] w-full items-center justify-center rounded-full border border-ink bg-lime px-5 py-3 text-base font-bold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                  >
                    {n.openApp}
                  </Link>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    <Link
                      href="/login"
                      onClick={() => setMobileOpen(false)}
                      className="inline-flex min-h-[46px] items-center justify-center rounded-full border border-ink/20 bg-white px-4 py-2.5 text-sm font-semibold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                    >
                      {n.login}
                    </Link>
                    <Link
                      href="/signup"
                      onClick={() => setMobileOpen(false)}
                      className="inline-flex min-h-[46px] items-center justify-center rounded-full border border-ink bg-lime px-4 py-2.5 text-sm font-bold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                    >
                      {n.signup}
                    </Link>
                  </div>
                )}
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
        </div>
      </nav>
    </header>
  );
}
