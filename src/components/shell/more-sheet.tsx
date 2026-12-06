"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { useI18n } from "@/i18n/i18n-context";
import { cn } from "@/lib/utils";
import { Glass } from "@/components/ui/glass";
import { MORE_NAV_ITEMS } from "./nav-items";

export interface MoreSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function MoreSheet({ open, onOpenChange }: MoreSheetProps) {
  const pathname = usePathname();
  const { t } = useI18n();

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-ink/20 backdrop-blur-xs" />
        <Dialog.Content className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-md focus:outline-none sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2">
          <Glass variant="frost" className="flex flex-col gap-4 p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <Dialog.Title className="font-display text-xl font-extrabold text-ink">
                  {t.nav.moreTitle}
                </Dialog.Title>
                <Dialog.Description className="text-sm text-ink-muted">
                  {t.nav.moreSubtitle}
                </Dialog.Description>
              </div>

              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label={t.nav.closeSheet}
                  className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-ink/12 bg-white/75 text-ink hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                >
                  <X className="h-4 w-4" strokeWidth={1.5} />
                </button>
              </Dialog.Close>
            </div>

            <nav aria-label={t.nav.moreTitle} className="grid grid-cols-1 gap-2">
              {MORE_NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = pathname === item.href;
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    onClick={() => onOpenChange(false)}
                    className={cn(
                      "flex min-h-[48px] items-center gap-3 rounded-[20px] border px-4 py-2.5 text-base font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink",
                      isActive
                        ? "border-ink/25 bg-blue text-ink"
                        : "border-ink/12 bg-white/65 text-ink hover:bg-blue-soft/60"
                    )}
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-ink/12 bg-blue-soft">
                      <Icon className="h-4 w-4 text-ink" strokeWidth={1.5} />
                    </span>
                    <span>{t.nav[item.id]}</span>
                  </Link>
                );
              })}
            </nav>
          </Glass>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
