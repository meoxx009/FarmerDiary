"use client";

import * as React from "react";
import { useI18n } from "@/i18n/i18n-context";
import { OfflineBanner } from "@/components/ui/states";

function subscribeOnlineStatus(callback: () => void): () => void {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

function getOnlineSnapshot(): boolean {
  return navigator.onLine;
}

function getServerSnapshot(): boolean {
  return true;
}

export function OfflineDetector() {
  const { t } = useI18n();
  const isOnline = React.useSyncExternalStore(
    subscribeOnlineStatus,
    getOnlineSnapshot,
    getServerSnapshot
  );

  if (isOnline) return null;

  return (
    <div role="status" aria-live="polite" className="mx-auto w-full max-w-6xl px-4 pt-3 sm:px-6">
      <OfflineBanner message={t.shell.offlineBanner} />
    </div>
  );
}
