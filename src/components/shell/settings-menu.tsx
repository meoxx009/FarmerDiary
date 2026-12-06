"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import {
  Check,
  Languages,
  LogOut,
  ShieldAlert,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import { useI18n } from "@/i18n/i18n-context";
import type { Locale } from "@/i18n/types";
import { clearLocalAuthCookiesAndDemo } from "@/lib/auth/demo-session";
import { useAuthSession } from "@/lib/auth/use-auth-session";
import { deleteAllUserData } from "@/lib/privacy";
import { useAppStore } from "@/stores/app-store";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Toggle } from "@/components/ui/toggle";

export interface SettingsMenuProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function SettingsMenu({ open, onOpenChange }: SettingsMenuProps) {
  const router = useRouter();
  const { locale, setLocale, t } = useI18n();
  const s = t.settings;
  const auth = useAuthSession();

  const liteVisuals = useAppStore((state) => state.liteVisuals);
  const setLiteVisuals = useAppStore((state) => state.setLiteVisuals);

  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [accountConfirmOpen, setAccountConfirmOpen] = React.useState(false);
  const [deleteTyped, setDeleteTyped] = React.useState("");
  const [deleteError, setDeleteError] = React.useState<string | null>(null);
  const [deleting, setDeleting] = React.useState(false);
  const [loggingOut, setLoggingOut] = React.useState(false);
  const logoutLockRef = React.useRef(false);
  const [toastMsg, setToastMsg] = React.useState<string | null>(null);
  const toastTimerRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showToast = (msg: string) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToastMsg(msg);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
      toastTimerRef.current = null;
    }, 4500);
  };

  const handleConfirmDelete = async () => {
    setDeleting(true);
    try {
      await deleteAllUserData();
      setConfirmOpen(false);
      onOpenChange(false);
      showToast(s.deleteSuccessToast);
    } finally {
      setDeleting(false);
    }
  };

  const handleConfirmDeleteAccount = async () => {
    if (deleteTyped.trim() !== "DELETE") return;
    setDeleting(true);
    setDeleteError(null);
    try {
      const res = await fetch("/api/account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmation: "DELETE" }),
      });
      if (!res.ok) {
        setDeleteError(s.deleteAccountError);
        return;
      }
      await deleteAllUserData();
      clearLocalAuthCookiesAndDemo(true);
      setDeleteTyped("");
      setAccountConfirmOpen(false);
      onOpenChange(false);
      router.push("/");
      router.refresh();
    } catch {
      setDeleteError(s.deleteAccountError);
    } finally {
      setDeleting(false);
    }
  };

  const isDemoOrGuest = auth.status === "guest" || auth.isDemoAuth;
  const showLogoutAction =
    auth.status === "authenticated" || auth.status === "guest";

  const handleLogout = async () => {
    if (logoutLockRef.current || loggingOut) return;
    logoutLockRef.current = true;
    setLoggingOut(true);
    try {
      const { localOnlyFallback } = await auth.signOut();
      if (localOnlyFallback && typeof window !== "undefined") {
        try {
          window.sessionStorage.setItem("fd-logout-toast", "1");
          window.dispatchEvent(new Event("fd-logout-toast"));
        } catch {
          // Ignore storage restrictions
        }
      }
      onOpenChange(false);
      router.replace("/");
      router.refresh();
    } finally {
      logoutLockRef.current = false;
      setLoggingOut(false);
    }
  };

  const languageOptions: ReadonlyArray<{ code: Locale; label: string }> = [
    { code: "hi", label: t.lang.hi },
    { code: "en", label: t.lang.en },
  ];

  return (
    <>
      <Dialog.Root open={open} onOpenChange={onOpenChange}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-[55] bg-ink/20 backdrop-blur-xs" />
          <Dialog.Content
            className={cn(
              "glass-popover fixed inset-x-3 bottom-3 z-[var(--z-popover)] flex max-h-[85dvh] flex-col gap-4 overflow-y-auto rounded-[24px] p-5 text-ink focus:outline-none",
              "sm:inset-x-auto sm:top-[76px] sm:right-6 sm:bottom-auto sm:w-[390px] sm:max-h-[calc(100dvh-96px)]"
            )}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div>
                <Dialog.Title className="font-display text-xl font-extrabold text-ink">
                  {s.title}
                </Dialog.Title>
                <Dialog.Description className="text-sm text-ink-muted">
                  {s.subtitle}
                </Dialog.Description>
              </div>

              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label={s.close}
                  className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-ink/12 bg-white text-ink transition-colors hover:bg-blue-soft/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                >
                  <X className="h-4 w-4" strokeWidth={1.5} />
                </button>
              </Dialog.Close>
            </div>

            {/* Account status, Log out & Delete account */}
            <div
              data-testid="settings-account-section"
              className="flex flex-col gap-2.5 border-t border-ink/12 pt-3"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="eyebrow">{s.accountTitle}</p>
                {auth.status === "authenticated" && auth.isDemoAuth && (
                  <span className="rounded-full border border-blue bg-blue-soft/75 px-2 py-0.5 text-[11px] font-semibold text-ink">
                    {s.demoSessionBadge}
                  </span>
                )}
              </div>

              {auth.status === "authenticated" && auth.user ? (
                <div className="flex flex-col gap-2.5 rounded-[18px] border border-ink/12 bg-white/80 p-3">
                  <div className="flex items-start gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-blue bg-blue-soft/75">
                      <UserCheck className="h-4 w-4 text-ink" strokeWidth={1.6} aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-ink">
                        {auth.user.fullName}
                      </p>
                      <p className="truncate text-xs text-ink-muted">
                        {auth.user.email}
                      </p>
                      <p
                        data-testid="settings-auth-provider"
                        className="mt-1 inline-flex items-center rounded-full border border-ink/12 bg-white px-2 py-0.5 text-[11px] font-semibold text-ink-muted"
                      >
                        {auth.user.provider === "google"
                          ? s.signedInWithGoogle
                          : s.signedInWithEmail}
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2 rounded-[18px] border border-ink/12 bg-white/80 px-3 py-2.5">
                  <span className="text-xs font-semibold text-ink-muted">
                    {s.guestBadge}
                  </span>
                  <Link
                    href="/login"
                    onClick={() => onOpenChange(false)}
                    className="inline-flex min-h-[36px] items-center rounded-full border border-ink/20 bg-white px-3 text-xs font-semibold text-ink hover:bg-blue-soft/45"
                  >
                    {s.signInLinkBtn}
                  </Link>
                </div>
              )}

              <p className="text-xs font-medium text-ink-muted">
                {s.farmDataNotice}
              </p>
            </div>

            {/* Language */}
            <div className="flex flex-col gap-2 border-t border-ink/12 pt-3">
              <div className="flex items-center gap-2">
                <Languages className="h-4 w-4 text-ink" strokeWidth={1.5} />
                <p className="eyebrow">{s.languageTitle}</p>
              </div>

              <div
                role="group"
                aria-label={t.lang.toggleLabel}
                className="grid grid-cols-2 gap-2"
              >
                {languageOptions.map((opt) => {
                  const isActive = locale === opt.code;
                  return (
                    <button
                      key={opt.code}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => setLocale(opt.code)}
                      className={cn(
                        "flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-full border px-3 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink",
                        isActive
                          ? "border-ink/25 bg-blue text-ink"
                          : "border-ink/12 bg-white text-ink-muted hover:bg-blue-soft/50 hover:text-ink"
                      )}
                    >
                      {isActive && <Check className="h-3.5 w-3.5 text-ink" strokeWidth={2} />}
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Lite visuals */}
            <div className="flex flex-col gap-2 border-t border-ink/12 pt-3">
              <p className="eyebrow">{s.displayTitle}</p>
              <Toggle
                checked={liteVisuals}
                onCheckedChange={(val) => setLiteVisuals(val)}
                label={t.nav.liteVisualsLabel}
                description={t.nav.liteVisualsDesc}
              />
            </div>

            {/* Privacy & Delete actions */}
            <div className="flex flex-col gap-2.5 border-t border-ink/12 pt-3">
              <p className="eyebrow">{s.privacyTitle}</p>
              <p className="text-sm leading-relaxed text-ink-muted">{s.privacyBody}</p>

              <Button
                type="button"
                variant="secondary"
                showDot={false}
                onClick={() => setConfirmOpen(true)}
                className="w-full justify-center"
              >
                <Trash2 className="mr-2 h-4 w-4 text-warn" strokeWidth={1.6} />
                <span>{s.deleteAllBtn}</span>
              </Button>

              {auth.status === "authenticated" && (
                <Button
                  type="button"
                  variant="secondary"
                  showDot={false}
                  onClick={() => {
                    setDeleteTyped("");
                    setDeleteError(null);
                    setAccountConfirmOpen(true);
                  }}
                  data-testid="settings-delete-account-btn"
                  className="w-full justify-center"
                >
                  <ShieldAlert className="mr-2 h-4 w-4 text-warn" strokeWidth={1.6} />
                  <span>{s.deleteAccountBtn}</span>
                </Button>
              )}
            </div>

            {/* Log out / Exit demo (bottom item below separator) */}
            {showLogoutAction && (
              <div className="border-t border-ink/12 pt-3">
                <Button
                  type="button"
                  variant="secondary"
                  showDot={false}
                  loading={loggingOut}
                  disabled={loggingOut}
                  onClick={handleLogout}
                  data-testid="settings-logout-btn"
                  className="min-h-[44px] w-full justify-center text-ink"
                >
                  <LogOut
                    className="mr-2 h-4 w-4 shrink-0 text-ink"
                    strokeWidth={1.6}
                    aria-hidden="true"
                  />
                  <span>{isDemoOrGuest ? s.exitDemoBtn : s.logOutBtn}</span>
                </Button>
              </div>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* Local Data Confirmation Dialog */}
      <Dialog.Root open={confirmOpen} onOpenChange={setConfirmOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-[65] bg-ink/30 backdrop-blur-xs" />
          <Dialog.Content className="glass-popover fixed inset-x-3 bottom-3 z-[var(--z-modal)] mx-auto max-w-md rounded-[24px] p-5 text-ink focus:outline-none sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:p-6">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-ink/15 bg-blue-soft">
                <ShieldAlert className="h-5 w-5 text-warn" strokeWidth={1.6} />
              </span>
              <div className="flex flex-col gap-1.5">
                <Dialog.Title className="font-display text-lg font-extrabold text-ink">
                  {s.deleteConfirmTitle}
                </Dialog.Title>
                <Dialog.Description className="text-sm text-ink-muted">
                  {s.deleteConfirmDesc}
                </Dialog.Description>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap justify-end gap-2.5">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                showDot={false}
                disabled={deleting}
                onClick={() => setConfirmOpen(false)}
              >
                {s.cancelBtn}
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={deleting}
                onClick={handleConfirmDelete}
              >
                <Trash2 className="mr-1.5 h-4 w-4 text-ink" strokeWidth={1.6} />
                <span>{s.deleteConfirmBtn}</span>
              </Button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* Account + Data Deletion Dialog (requires typing DELETE) */}
      <Dialog.Root open={accountConfirmOpen} onOpenChange={setAccountConfirmOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-[65] bg-ink/30 backdrop-blur-xs" />
          <Dialog.Content
            data-testid="delete-account-dialog"
            className="glass-popover fixed inset-x-3 bottom-3 z-[var(--z-modal)] mx-auto max-w-md rounded-[24px] p-5 text-ink focus:outline-none sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:p-6"
          >
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-ink/15 bg-blue-soft">
                <ShieldAlert className="h-5 w-5 text-warn" strokeWidth={1.6} />
              </span>
              <div className="flex flex-col gap-1.5">
                <Dialog.Title className="font-display text-lg font-extrabold text-ink">
                  {s.deleteAccountTitle}
                </Dialog.Title>
                <Dialog.Description className="text-sm text-ink-muted">
                  {s.deleteAccountDesc}
                </Dialog.Description>
              </div>
            </div>

            <div className="mt-4">
              <Label htmlFor="delete-account-input">{s.deleteTypePrompt}</Label>
              <Input
                id="delete-account-input"
                data-testid="delete-account-confirm-input"
                value={deleteTyped}
                onChange={(e) => setDeleteTyped(e.target.value)}
                placeholder={s.deleteTypePlaceholder}
                autoComplete="off"
              />
              {deleteError && (
                <p role="alert" className="mt-1.5 text-xs font-medium text-warn">
                  {deleteError}
                </p>
              )}
            </div>

            <div className="mt-5 flex flex-wrap justify-end gap-2.5">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                showDot={false}
                disabled={deleting}
                onClick={() => setAccountConfirmOpen(false)}
              >
                {s.cancelBtn}
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                loading={deleting}
                disabled={deleting || deleteTyped.trim() !== "DELETE"}
                onClick={handleConfirmDeleteAccount}
                data-testid="delete-account-confirm-submit"
              >
                <Trash2 className="mr-1.5 h-4 w-4 text-ink" strokeWidth={1.6} />
                <span>{s.deleteAccountConfirmBtn}</span>
              </Button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* Toast confirmation */}
      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="glass-ink fixed bottom-24 left-1/2 z-[80] flex -translate-x-1/2 items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white shadow-lg sm:bottom-6"
        >
          <Check className="h-4 w-4 text-lime" strokeWidth={2} />
          <span>{toastMsg}</span>
        </div>
      )}
    </>
  );
}
