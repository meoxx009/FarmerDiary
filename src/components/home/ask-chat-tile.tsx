"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Mic, Send } from "lucide-react";
import type { TranslationDictionary } from "@/i18n/types";
import { Button, Glass, Input } from "@/components/ui";

export function AskChatTile({ t }: { t: TranslationDictionary }) {
  const router = useRouter();
  const a = t.homeDashboard.askTile;
  const [question, setQuestion] = React.useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = question.trim();
    router.push(q ? `/chat?q=${encodeURIComponent(q)}` : "/chat");
  };

  return (
    <Glass
      variant="blue"
      className="flex h-full flex-col justify-between gap-4 p-5 sm:p-6 lg:col-span-6"
    >
      <p className="eyebrow">{a.eyebrow}</p>

      <form onSubmit={handleSubmit} className="flex flex-wrap items-center gap-2.5">
        <div className="min-w-[180px] flex-1">
          <Input
            aria-label={a.eyebrow}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={a.placeholder}
          />
        </div>

        <Button
          variant="secondary"
          size="icon"
          aria-label={a.micAria}
          onClick={() => router.push("/chat?voice=1")}
        >
          <Mic className="h-4 w-4 text-ink" strokeWidth={1.5} />
        </Button>

        <Button type="submit" variant="primary" size="default">
          <Send className="mr-1.5 inline h-4 w-4" strokeWidth={1.5} />
          {a.sendLabel}
        </Button>
      </form>
    </Glass>
  );
}
