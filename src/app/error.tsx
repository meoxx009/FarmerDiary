"use client";

import Link from "next/link";
import { AlertTriangle, RotateCw } from "lucide-react";
import { useI18n } from "@/i18n/i18n-context";
import { Button } from "@/components/ui/button";
import { Glass } from "@/components/ui/glass";
import { HeadlineDot } from "@/components/ui/headline-dot";

export default function GlobalErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { t } = useI18n();

  return (
    <div className="mx-auto flex w-full max-w-xl flex-1 items-center justify-center py-10">
      <Glass variant="frost" className="flex w-full flex-col items-start gap-5 p-6 sm:p-8">
        <span className="flex h-12 w-12 items-center justify-center rounded-full border border-ink/12 bg-blue-soft">
          <AlertTriangle className="h-5 w-5 text-warn" strokeWidth={1.5} aria-hidden="true" />
        </span>

        <div className="flex flex-col gap-2">
          <p className="eyebrow">{t.shell.errorEyebrow}</p>
          <h1 className="font-display text-2xl font-extrabold text-ink sm:text-3xl">
            <HeadlineDot text={t.shell.errorTitle} dotSize="lg" />
          </h1>
          <p className="text-base text-ink-muted">{t.shell.errorDesc}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button variant="primary" onClick={reset}>
            <RotateCw className="mr-1.5 inline h-4 w-4" strokeWidth={1.5} />
            {t.shell.errorRetry}
          </Button>
          <Button variant="secondary" showDot={false} asChild>
            <Link href="/home">
              <span>{t.shell.errorHome}</span>
              <span
                aria-hidden="true"
                className="inline-block h-2 w-2 shrink-0 rounded-full bg-lime ring-1 ring-ink/35"
              />
            </Link>
          </Button>
        </div>
      </Glass>
    </div>
  );
}
