"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Volume2,
  WifiOff,
} from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useSpeech } from "@/hooks/use-speech";
import { useToday } from "@/hooks/use-today";
import { useI18n } from "@/i18n/i18n-context";
import type { ChatToolCard } from "@/lib/ai/chat-tools";
import { useAuthSession } from "@/lib/auth/use-auth-session";
import { db } from "@/lib/dexie";
import { useAppStore } from "@/stores/app-store";
import { cn } from "@/lib/utils";
import {
  AIDisclaimer,
  Button,
  Chip,
  ErrorRetry,
  Glass,
  HeadlineDot,
  Input,
} from "@/components/ui";
import { ChatToolCards } from "./chat-tool-cards";

const LocationSheet = dynamic(
  () => import("@/components/shell/location-sheet").then((m) => m.LocationSheet),
  { ssr: false }
);

const CLIENT_SLOW_WAIT_MS = 8_000;
const CLIENT_TIMEOUT_MS = 28_000;

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  uiOnly?: boolean;
  cards?: ReadonlyArray<ChatToolCard>;
  sourceSummary?: string | null;
  includeAdviceDisclaimer?: boolean;
  suggestions?: ReadonlyArray<string>;
  needsLocation?: boolean;
}

interface ChatApiSuccess {
  ok: true;
  mode: "gemini" | "basic";
  reply: string;
  cards: ReadonlyArray<ChatToolCard>;
  sourceSummary?: string | null;
  includeAdviceDisclaimer: boolean;
  resolvedCrop?: string;
  suggestions?: ReadonlyArray<string>;
  needsLocation?: boolean;
}

function stripDisclaimerText(
  raw: string,
  bannerEn: string,
  bannerHi: string
): string {
  return raw
    .replace(bannerEn, "")
    .replace(bannerHi, "")
    .replace(/\n{2,}$/, "")
    .trim();
}

export function ChatWorkspace() {
  const { locale, t } = useI18n();
  const cp = t.chatPage;
  const auth = useAuthSession();
  const isGuestOrAnon =
    auth.status === "guest" || auth.status === "anonymous";
  const prefersReduced = useReducedMotion();
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q")?.trim() ?? "";

  const stateCode = useAppStore((s) => s.state);
  const districtCode = useAppStore((s) => s.district);
  const geoLocation = useAppStore((s) => s.geoLocation);
  const cropId = useAppStore((s) => s.crop);
  const demoMode = useAppStore((s) => s.demoMode);
  const { today, season } = useToday();

  const [messages, setMessages] = React.useState<ReadonlyArray<ChatMessage>>(() => [
    {
      id: "welcome",
      role: "assistant",
      text: cp.welcomeMessage,
      uiOnly: true,
    },
  ]);
  const [inputText, setInputText] = React.useState("");
  const [isSending, setIsSending] = React.useState(false);
  const [isSlowWait, setIsSlowWait] = React.useState(false);
  const [locationOpen, setLocationOpen] = React.useState(false);
  const [activeMode, setActiveMode] = React.useState<"basic" | "gemini">("basic");
  const [isOffline, setIsOffline] = React.useState(false);
  const [chatResolvedCrop, setChatResolvedCrop] = React.useState<{
    baseCrop: string;
    crop: string;
  } | null>(null);
  const lastCrop =
    chatResolvedCrop && chatResolvedCrop.baseCrop === cropId
      ? chatResolvedCrop.crop
      : cropId;
  const [chatErrorState, setChatErrorState] = React.useState<{
    kind: "busy" | "rate_limit";
    errorCode?: string;
    retryText?: string;
  } | null>(null);

  const scrollBottomRef = React.useRef<HTMLDivElement | null>(null);
  const autoQuerySentRef = React.useRef(false);
  const abortControllerRef = React.useRef<AbortController | null>(null);
  const latestReqSeqRef = React.useRef(0);
  const messagesRef = React.useRef(messages);
  const lastCropRef = React.useRef(lastCrop);

  React.useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  React.useEffect(() => {
    lastCropRef.current = lastCrop;
  }, [lastCrop]);

  React.useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const {
    sttSupported,
    ttsSupported,
    isListening,
    speakingId,
    sttError,
    clearSttError,
    startListening,
    stopListening,
    speakMessage,
    stopSpeaking,
  } = useSpeech(locale);

  React.useEffect(() => {
    let active = true;
    fetch("/api/health", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { sources?: { chatAssistant?: { status?: string } } } | null) => {
        if (!active) return;
        if (json?.sources?.chatAssistant?.status === "configured") {
          setActiveMode("gemini");
        }
      })
      .catch(() => {
        // ignore health check error
      });
    return () => {
      active = false;
    };
  }, []);

  React.useEffect(() => {
    const syncOnline = () => setIsOffline(!navigator.onLine);
    syncOnline();
    window.addEventListener("online", syncOnline);
    window.addEventListener("offline", syncOnline);
    return () => {
      window.removeEventListener("online", syncOnline);
      window.removeEventListener("offline", syncOnline);
    };
  }, []);

  React.useEffect(() => {
    scrollBottomRef.current?.scrollIntoView({
      behavior: prefersReduced ? "auto" : "smooth",
    });
  }, [messages.length, isSending, prefersReduced]);

  const sendMessage = React.useCallback(
    async (rawText: string, isRetry = false) => {
      const trimmed = rawText.trim().slice(0, 1000);
      if (!trimmed || isGuestOrAnon || auth.status === "loading") {
        return;
      }

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;
      const reqSeq = ++latestReqSeqRef.current;

      let timedOut = false;
      const slowTimer = window.setTimeout(() => {
        if (latestReqSeqRef.current === reqSeq) {
          setIsSlowWait(true);
        }
      }, CLIENT_SLOW_WAIT_MS);
      const timeoutTimer = window.setTimeout(() => {
        if (latestReqSeqRef.current === reqSeq) {
          timedOut = true;
          controller.abort();
        }
      }, CLIENT_TIMEOUT_MS);

      stopListening();
      clearSttError();
      setChatErrorState(null);
      setIsSlowWait(false);

      const snapshotBeforeSend = messagesRef.current;
      const lastUserText = isRetry
        ? ([...snapshotBeforeSend]
            .reverse()
            .find((m) => m.role === "user" && !m.uiOnly)?.text ?? trimmed)
        : trimmed;

      if (!isRetry) {
        const userMsg: ChatMessage = {
          id: `u-${Date.now()}-${reqSeq}`,
          role: "user",
          text: trimmed,
        };
        setMessages((prev) => [...prev, userMsg]);
        setInputText("");
      }

      if (typeof navigator !== "undefined" && !navigator.onLine) {
        window.clearTimeout(slowTimer);
        window.clearTimeout(timeoutTimer);
        setMessages((prev) => [
          ...prev,
          {
            id: `b-off-${Date.now()}-${reqSeq}`,
            role: "assistant",
            text: cp.offlineNotice,
            uiOnly: true,
          },
        ]);
        return;
      }

      setIsSending(true);
      try {
        // Summarize local Dexie expenses cleanly (aggregate numbers only, never personal PII)
        let expenses: ReadonlyArray<{ amount: number }> = [];
        try {
          expenses = await db.expenses
            .where("crop")
            .equals(lastCropRef.current || cropId)
            .toArray();
        } catch {
          expenses = [];
        }
        if (latestReqSeqRef.current !== reqSeq || controller.signal.aborted) {
          return;
        }
        const totalSpent = expenses.reduce(
          (sum, e) => sum + (Number.isFinite(e.amount) ? e.amount : 0),
          0
        );

        const cleanTurns = snapshotBeforeSend
          .filter((m) => !m.uiOnly && m.id !== "welcome" && m.id !== "welcome-reset")
          .map((m) => ({
            role: m.role,
            text: stripDisclaimerText(
              m.text,
              t.foundation.aiBanner,
              t.foundation.aiBannerHi
            ).slice(0, 1000),
          }))
          .filter((m) => m.text.length > 0)
          .slice(-20);
        const firstUserIdx = cleanTurns.findIndex((m) => m.role === "user");
        const recentHistory = firstUserIdx >= 0 ? cleanTurns.slice(firstUserIdx) : [];

        const res = await fetch("/api/chat", {
          method: "POST",
          cache: "no-store",
          signal: controller.signal,
          headers: {
            "Content-Type": "application/json",
            Accept: "text/event-stream",
          },
          body: JSON.stringify({
            message: lastUserText,
            history: recentHistory,
            locale,
            stream: true,
            context: {
              state: stateCode,
              district: districtCode,
              crop: lastCropRef.current || cropId,
              lastCrop: lastCropRef.current || cropId,
              demoMode,
              today,
              season: season.id,
              ...(geoLocation
                ? {
                    geoLocation: {
                      latitude: geoLocation.latitude,
                      longitude: geoLocation.longitude,
                    },
                  }
                : {}),
              diarySummary: {
                totalSpent,
                entryCount: expenses.length,
                crop: lastCropRef.current || cropId,
              },
            },
          }),
        });

        if (latestReqSeqRef.current !== reqSeq || controller.signal.aborted) {
          return;
        }

        if (!res.ok) {
          const errJson = (await res.json().catch(() => null)) as {
            code?: string;
            error?: string;
          } | null;
          if (latestReqSeqRef.current !== reqSeq) return;
          if (
            res.status === 429 ||
            errJson?.code === "RATE_LIMIT" ||
            errJson?.error === "RATE_LIMIT"
          ) {
            setChatErrorState({ kind: "rate_limit" });
          } else {
            setChatErrorState({
              kind: "busy",
              errorCode: errJson?.code ?? `E_HTTP_${res.status}`,
              retryText: lastUserText,
            });
          }
          return;
        }

        const contentType = res.headers.get("content-type") ?? "";
        if (!contentType.includes("text/event-stream") || !res.body) {
          const payload = (await res.json()) as ChatApiSuccess;
          if (latestReqSeqRef.current !== reqSeq || controller.signal.aborted) {
            return;
          }
          setActiveMode(payload.mode);
          if (payload.resolvedCrop) {
            setChatResolvedCrop({ baseCrop: cropId, crop: payload.resolvedCrop });
            try {
              window.sessionStorage.setItem("farmerdiary-last-chat-crop", payload.resolvedCrop);
            } catch {
              // ignore storage failures
            }
          }
          const botMsg: ChatMessage = {
            id: `b-${Date.now()}-${reqSeq}`,
            role: "assistant",
            text: payload.reply,
            cards: payload.cards,
            sourceSummary: payload.sourceSummary ?? null,
            includeAdviceDisclaimer: payload.includeAdviceDisclaimer,
            suggestions: payload.suggestions,
            needsLocation: payload.needsLocation,
          };
          setMessages((prev) => [...prev, botMsg]);
          return;
        }

        const streamingMsgId = `b-${Date.now()}-${reqSeq}`;
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let sseBuffer = "";
        let messageInserted = false;
        let currentEvent = "message";

        const processSseLine = (rawLine: string) => {
          if (latestReqSeqRef.current !== reqSeq || controller.signal.aborted) {
            return;
          }
          const line = rawLine.trim();
          if (!line) {
            currentEvent = "message";
            return;
          }
          if (line.startsWith("event:")) {
            currentEvent = line.slice(6).trim();
            return;
          }
          if (!line.startsWith("data:")) return;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr) return;

          try {
            const parsed: unknown = JSON.parse(jsonStr);
            if (currentEvent === "token") {
              const delta = (parsed as { text?: string }).text ?? "";
              if (!delta) return;
              if (!messageInserted) {
                messageInserted = true;
                setMessages((prev) => [
                  ...prev,
                  { id: streamingMsgId, role: "assistant", text: delta },
                ]);
              } else {
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === streamingMsgId ? { ...m, text: m.text + delta } : m
                  )
                );
              }
            } else if (currentEvent === "done") {
              const payload = parsed as ChatApiSuccess;
              setActiveMode(payload.mode);
              if (payload.resolvedCrop) {
                setChatResolvedCrop({ baseCrop: cropId, crop: payload.resolvedCrop });
                try {
                  window.sessionStorage.setItem("farmerdiary-last-chat-crop", payload.resolvedCrop);
                } catch {
                  // ignore storage failures
                }
              }
              const finalBotMsg: ChatMessage = {
                id: streamingMsgId,
                role: "assistant",
                text: payload.reply,
                cards: payload.cards,
                sourceSummary: payload.sourceSummary ?? null,
                includeAdviceDisclaimer: payload.includeAdviceDisclaimer,
                suggestions: payload.suggestions,
                needsLocation: payload.needsLocation,
              };
              setMessages((prev) =>
                messageInserted
                  ? prev.map((m) => (m.id === streamingMsgId ? finalBotMsg : m))
                  : [...prev, finalBotMsg]
              );
              messageInserted = true;
            } else if (currentEvent === "error") {
              const code = (parsed as { code?: string }).code;
              if (messageInserted) {
                setMessages((prev) => prev.filter((m) => m.id !== streamingMsgId));
              }
              setChatErrorState(
                code === "RATE_LIMIT"
                  ? { kind: "rate_limit" }
                  : {
                      kind: "busy",
                      errorCode: code ?? "E_PROVIDER",
                      retryText: lastUserText,
                    }
              );
            }
          } catch {
            // ignore malformed SSE chunk
          }
        };

        while (true) {
          const { done, value } = await reader.read();
          if (done || latestReqSeqRef.current !== reqSeq || controller.signal.aborted) {
            break;
          }
          sseBuffer += decoder.decode(value, { stream: true });
          let nl = sseBuffer.indexOf("\n");
          while (nl !== -1) {
            const line = sseBuffer.slice(0, nl);
            sseBuffer = sseBuffer.slice(nl + 1);
            processSseLine(line);
            nl = sseBuffer.indexOf("\n");
          }
        }
        if (sseBuffer.trim() && latestReqSeqRef.current === reqSeq && !controller.signal.aborted) {
          processSseLine(sseBuffer);
        }
      } catch (err) {
        if (timedOut && latestReqSeqRef.current === reqSeq) {
          setChatErrorState({
            kind: "busy",
            errorCode: "E_TIMEOUT",
            retryText: lastUserText,
          });
          return;
        }
        if (
          (err instanceof DOMException && err.name === "AbortError") ||
          latestReqSeqRef.current !== reqSeq
        ) {
          return;
        }
        setChatErrorState({
          kind: "busy",
          errorCode: "E_PROVIDER",
          retryText: lastUserText,
        });
      } finally {
        window.clearTimeout(slowTimer);
        window.clearTimeout(timeoutTimer);
        if (latestReqSeqRef.current === reqSeq) {
          setIsSending(false);
          setIsSlowWait(false);
        }
      }
    },
    [
      isGuestOrAnon,
      auth.status,
      stopListening,
      clearSttError,
      cp.offlineNotice,
      cropId,
      t.foundation.aiBanner,
      t.foundation.aiBannerHi,
      locale,
      stateCode,
      districtCode,
      geoLocation,
      demoMode,
      today,
      season.id,
    ]
  );

  // Auto-send query forwarded from Home ?q= cleanly after auth settles
  React.useEffect(() => {
    if (
      !initialQuery ||
      autoQuerySentRef.current ||
      auth.status !== "authenticated"
    ) {
      return;
    }
    autoQuerySentRef.current = true;
    const timer = window.setTimeout(() => {
      void sendMessage(initialQuery);
    }, 50);
    return () => window.clearTimeout(timer);
  }, [initialQuery, auth.status, sendMessage]);

  const handleResetChat = () => {
    latestReqSeqRef.current += 1;
    abortControllerRef.current?.abort();
    setIsSending(false);
    stopListening();
    stopSpeaking();
    clearSttError();
    setChatErrorState(null);
    setMessages([
      {
        id: "welcome-reset",
        role: "assistant",
        text: cp.welcomeMessage,
        uiOnly: true,
      },
    ]);
    setChatResolvedCrop(null);
  };

  const handleMicToggle = () => {
    if (isListening) {
      stopListening();
      return;
    }
    startListening((transcript) => {
      // Populate input with interim/final transcript only; never auto-send
      setInputText(transcript);
    });
  };

  const handleMessageSpeak = (msg: ChatMessage) => {
    if (speakingId === msg.id) {
      stopSpeaking();
    } else {
      const spokenBody = stripDisclaimerText(
        msg.text,
        t.foundation.aiBanner,
        t.foundation.aiBannerHi
      );
      speakMessage(msg.id, spokenBody);
    }
  };

  const sttErrorMessage =
    sttError === "not-allowed"
      ? cp.voiceErrorNotAllowed
      : sttError === "no-speech"
        ? cp.voiceErrorNoSpeech
        : sttError === "network"
          ? cp.voiceErrorNetwork
          : sttError === "other"
            ? cp.voiceErrorGeneric
            : null;

  return (
    <Glass
      variant="frost"
      className="flex h-[calc(100dvh-11rem)] min-h-[540px] flex-col justify-between p-4 sm:p-6 lg:h-[calc(100dvh-7.5rem)]"
    >
      {/* Top Chat Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink/12 pb-3">
        <div>
          <p className="eyebrow">{cp.eyebrow}</p>
          <div className="mt-0.5 flex flex-wrap items-center gap-2">
            <h1 className="font-display text-xl font-extrabold text-ink sm:text-2xl">
              <HeadlineDot text={cp.title} dotSize="md" />
            </h1>
            <span className="inline-flex items-center gap-1 rounded-full border border-ink/15 bg-blue-soft/80 px-2.5 py-0.5 text-xs font-semibold text-ink">
              <Sparkles className="h-3 w-3" strokeWidth={1.6} />
              <span>
                {activeMode === "basic" ? cp.basicModeBadge : cp.liveModeBadge}
              </span>
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleResetChat}
            aria-label={cp.clearChatBtn}
          >
            <RotateCcw className="h-4 w-4" strokeWidth={1.6} />
            <span className="hidden sm:inline">{cp.clearChatBtn}</span>
          </Button>
        </div>
      </div>

      {/* Scrollable Chat Messages */}
      <div className="my-3 flex flex-1 flex-col gap-3 overflow-y-auto pr-1">
        {isOffline && (
          <div className="flex items-center gap-2 rounded-2xl border border-warn/40 bg-white/85 px-3.5 py-2 text-xs font-semibold text-warn">
            <WifiOff className="h-4 w-4 shrink-0" strokeWidth={1.6} />
            <span>{cp.offlineNotice}</span>
          </div>
        )}

        {/* Suggested glass chips */}
        {!isGuestOrAnon && messages.length <= 1 && (
          <div className="flex flex-col gap-2 py-1">
            <p className="text-xs font-semibold tracking-wider uppercase text-ink-muted">
              {cp.suggestionsLabel}
            </p>
            <div className="flex flex-wrap gap-2">
              {cp.suggestions.map((q) => (
                <Chip
                  key={q}
                  onClick={() => void sendMessage(q)}
                  className="bg-white/80 hover:bg-blue-soft/65"
                >
                  {q}
                </Chip>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg, msgIdx) => {
          const isSpeakingThis = speakingId === msg.id;
          const isLatestMsg = msgIdx === messages.length - 1;
          const cleanDisplayText = stripDisclaimerText(
            msg.text,
            t.foundation.aiBanner,
            t.foundation.aiBannerHi
          );
          return (
            <div
              key={msg.id}
              data-testid={
                msg.role === "assistant" ? "chat-assistant-msg" : "chat-user-msg"
              }
              className={cn(
                "flex max-w-[92%] flex-col sm:max-w-[82%]",
                msg.role === "user"
                  ? "self-end items-end"
                  : "self-start items-start"
              )}
            >
              <div
                className={cn(
                  "rounded-[20px] px-4 py-3 text-sm leading-relaxed sm:text-base",
                  msg.role === "user"
                    ? "border border-ink/15 bg-blue-soft text-ink"
                    : "glass-frost border border-ink/12 bg-white/85 text-ink"
                )}
              >
                <div className="flex items-start justify-between gap-2.5">
                  <p className="min-w-0 flex-1 whitespace-pre-line">
                    {cleanDisplayText}
                  </p>

                  {msg.role === "assistant" && ttsSupported && (
                    <button
                      type="button"
                      data-testid="chat-msg-speaker-btn"
                      onClick={() => handleMessageSpeak(msg)}
                      aria-label={
                        isSpeakingThis ? cp.messageStopAria : cp.messageSpeakAria
                      }
                      aria-pressed={isSpeakingThis}
                      className={cn(
                        "inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink",
                        isSpeakingThis
                          ? "border-ink bg-blue text-ink"
                          : "border-ink/15 bg-white/80 text-ink hover:bg-blue-soft/60"
                      )}
                    >
                      {isSpeakingThis ? (
                        <Square className="h-3.5 w-3.5 fill-current" strokeWidth={1.6} />
                      ) : (
                        <Volume2 className="h-4 w-4" strokeWidth={1.6} />
                      )}
                    </button>
                  )}
                </div>

                {msg.cards && msg.cards.length > 0 && (
                  <ChatToolCards
                    t={t}
                    locale={locale}
                    cards={msg.cards}
                    onOpenLocation={() => setLocationOpen(true)}
                  />
                )}

                {msg.needsLocation && (
                  <div className="mt-2.5">
                    <button
                      type="button"
                      data-testid="chat-set-location-chip"
                      onClick={() => setLocationOpen(true)}
                      className="inline-flex min-h-[44px] w-fit cursor-pointer items-center gap-2 rounded-full border border-ink bg-lime px-4 py-2 text-xs font-bold text-ink transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                    >
                      <span>{cp.setLocationChip}</span>
                    </button>
                  </div>
                )}

                {msg.sourceSummary && (
                  <p
                    data-testid="chat-msg-source"
                    className="mt-2 text-[11px] font-medium text-ink-muted"
                  >
                    {msg.sourceSummary}
                  </p>
                )}

                {msg.includeAdviceDisclaimer && (
                  <div className="mt-3">
                    <AIDisclaimer
                      showPrefix={false}
                      text={
                        locale === "hi"
                          ? t.foundation.aiBannerHi
                          : t.foundation.aiBanner
                      }
                    />
                  </div>
                )}
              </div>

              {!isGuestOrAnon &&
                msg.role === "assistant" &&
                isLatestMsg &&
                !isSending &&
                msg.suggestions &&
                msg.suggestions.length > 0 && (
                  <div
                    data-testid="chat-followup-chips"
                    className="mt-2 flex flex-wrap gap-1.5"
                  >
                    {msg.suggestions.map((chipText) => (
                      <Chip
                        key={chipText}
                        onClick={() => void sendMessage(chipText)}
                        className="bg-white/85 text-xs hover:bg-blue-soft/65"
                      >
                        {chipText}
                      </Chip>
                    ))}
                  </div>
                )}
            </div>
          );
        })}

        {chatErrorState?.kind === "busy" && (
          <ErrorRetry
            message={t.foundation.aiBusyMessage}
            retryLabel={t.foundation.aiRetryBtn}
            errorCode={chatErrorState.errorCode}
            onRetry={() => {
              if (chatErrorState.retryText) {
                void sendMessage(chatErrorState.retryText, true);
              }
            }}
          />
        )}

        {chatErrorState?.kind === "rate_limit" && (
          <Glass
            variant="frost"
            role="status"
            data-testid="chat-rate-limit-banner"
            className="flex items-center gap-2.5 border border-warn/40 bg-white/90 px-4 py-3 text-sm font-semibold text-ink"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 text-warn" strokeWidth={1.6} />
            <span>{t.foundation.aiRateLimitMessage}</span>
          </Glass>
        )}

        {isSending && (
          <div
            data-testid="chat-typing-indicator"
            className="glass-frost flex w-fit items-center gap-2 rounded-[20px] px-4 py-3 text-xs font-medium text-ink-muted"
          >
            <span className="flex items-center gap-1" aria-hidden="true">
              {[0, 1, 2].map((dot) => (
                <motion.span
                  key={dot}
                  className="h-1.5 w-1.5 rounded-full bg-ink"
                  animate={
                    prefersReduced
                      ? undefined
                      : { opacity: [0.3, 1, 0.3], y: [0, -2, 0] }
                  }
                  transition={
                    prefersReduced
                      ? undefined
                      : { duration: 0.9, delay: dot * 0.15, repeat: Infinity }
                  }
                />
              ))}
            </span>
            <span>{isSlowWait ? cp.slowWaitLabel : cp.typingLabel}</span>
          </div>
        )}

        <div ref={scrollBottomRef} />
      </div>

      {/* Composer / Sign-in Guest Prompt */}
      <div className="flex flex-col gap-2 border-t border-ink/12 pt-3">
        {isGuestOrAnon ? (
          <div
            data-testid="chat-guest-signin-cta"
            className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-ink/12 bg-white/85 px-4 py-3"
          >
            <p className="text-sm font-semibold text-ink">
              {t.foundation.aiSignInPrompt}
            </p>
            <Link href="/login?next=/chat">
              <Button type="button" variant="primary" size="sm">
                {t.foundation.aiSignInCta}
              </Button>
            </Link>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(inputText);
            }}
            className="flex items-center gap-2"
          >
            <div className="min-w-0 flex-1">
              <Input
                data-testid="chat-input"
                aria-label={cp.inputPlaceholder}
                value={inputText}
                maxLength={1000}
                onChange={(e) => {
                  setInputText(e.target.value);
                  if (sttError) clearSttError();
                }}
                placeholder={cp.inputPlaceholder}
              />
            </div>

            {/* Voice Mic Button with animated sound-wave rings + lime active dot */}
            <div className="relative flex items-center justify-center">
              {isListening && !prefersReduced && (
                <motion.span
                  aria-hidden="true"
                  initial={{ scale: 0.95, opacity: 0.7 }}
                  animate={{ scale: [1, 1.45, 1], opacity: [0.65, 0, 0.65] }}
                  transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut" }}
                  className="pointer-events-none absolute inset-0 rounded-full border-2 border-blue bg-blue-soft/50"
                />
              )}

              <button
                type="button"
                data-testid="chat-mic-btn"
                disabled={!sttSupported}
                onClick={handleMicToggle}
                aria-label={isListening ? cp.micStopAria : cp.micStartAria}
                aria-pressed={isListening}
                className={cn(
                  "relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink",
                  !sttSupported
                    ? "cursor-not-allowed border-ink/10 bg-white/40 text-ink-muted opacity-60"
                    : isListening
                      ? "cursor-pointer border-ink bg-blue text-ink"
                      : "cursor-pointer border-ink/20 bg-white/80 text-ink hover:bg-white"
                )}
              >
                {sttSupported ? (
                  <Mic className="h-4 w-4" strokeWidth={1.6} />
                ) : (
                  <MicOff className="h-4 w-4" strokeWidth={1.6} />
                )}
                {isListening && (
                  <span
                    aria-hidden="true"
                    className="absolute -top-0.5 -right-0.5 h-3 w-3 rounded-full bg-lime ring-2 ring-white"
                  />
                )}
              </button>
            </div>

            <Button
              type="submit"
              variant="primary"
              disabled={!inputText.trim() || isSending}
            >
              <Send className="h-4 w-4" strokeWidth={1.6} />
              <span className="hidden sm:inline">{cp.sendBtn}</span>
            </Button>
          </form>
        )}

        {!isGuestOrAnon && isListening && (
          <p
            data-testid="chat-listening-label"
            className="text-xs font-semibold text-ink"
          >
            {cp.listeningLabel}
          </p>
        )}

        {!isGuestOrAnon && sttErrorMessage && (
          <p
            role="status"
            data-testid="chat-voice-error"
            className="flex items-center gap-1.5 text-xs font-medium text-ink"
          >
            <AlertTriangle
              className="h-3.5 w-3.5 shrink-0 text-warn"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            <span>{sttErrorMessage}</span>
          </p>
        )}

        {!isGuestOrAnon && !sttSupported && (
          <p data-testid="chat-voice-unsupported" className="text-xs text-ink-muted">
            {cp.voiceUnsupportedNote}
          </p>
        )}

        <p data-testid="chat-voice-privacy" className="text-[11px] text-ink-muted">
          {cp.voicePrivacyNote}
        </p>
      </div>

      {locationOpen && (
        <LocationSheet open={locationOpen} onOpenChange={setLocationOpen} />
      )}
    </Glass>
  );
}
