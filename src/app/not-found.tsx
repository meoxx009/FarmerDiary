"use client";

import Link from "next/link";
import { Compass } from "lucide-react";
import { useI18n } from "@/i18n/i18n-context";
import { Button } from "@/components/ui/button";
import { Glass } from "@/components/ui/glass";
import { HeadlineDot } from "@/components/ui/headline-dot";

export default function NotFoundPage() {
  const { t } = useI18n();

  return (
    <div className="mx-auto flex w-full max-w-xl flex-1 items-center justify-center py-10">
      <Glass variant="frost" diaryLines className="flex w-full flex-col items-start gap-5 p-6 sm:p-8">
        <span className="flex h-12 w-12 items-center justify-center rounded-full border border-ink/12 bg-blue-soft">
          <Compass className="h-5 w-5 text-ink" strokeWidth={1.5} aria-hidden="true" />
        </span>

        <div className="flex flex-col gap-2">
          <p className="eyebrow">{t.shell.notFoundEyebrow}</p>
          <h1 className="font-display text-2xl font-extrabold text-ink sm:text-3xl">
            <HeadlineDot text={t.shell.notFoundTitle} dotSize="lg" />
          </h1>
          <p className="text-base text-ink-muted">{t.shell.notFoundDesc}</p>
        </div>

        <Button variant="primary" asChild>
          <Link href="/home">{t.shell.notFoundCta}</Link>
        </Button>
      </Glass>
    </div>
  );
}
