"use client";

import * as React from "react";
import type { Locale } from "@/i18n/types";

export type SpeechErrorKind =
  | "not-allowed"
  | "no-speech"
  | "network"
  | "other";

interface SpeechRecognitionResultAlternative {
  readonly transcript: string;
}

interface SpeechRecognitionResultItem {
  readonly isFinal?: boolean;
  readonly 0: SpeechRecognitionResultAlternative;
}

interface SpeechRecognitionEventLike {
  readonly results: ArrayLike<SpeechRecognitionResultItem>;
}

interface SpeechRecognitionErrorEventLike {
  readonly error?: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

interface WindowWithSpeech extends Window {
  SpeechRecognition?: SpeechRecognitionCtor;
  webkitSpeechRecognition?: SpeechRecognitionCtor;
}

const subscribeNoop = () => () => {};

function getSpeechCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as WindowWithSpeech;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function hasSpeechSynthesis(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

export function stripTextForSpeech(raw: string): string {
  return raw
    // Markdown links [text](url) -> text
    .replace(/\[([^\]]+)\]\((?:https?:\/\/|\/)[^)]+\)/g, "$1")
    // Bare URLs
    .replace(/https?:\/\/\S+/gi, "")
    // Markdown headings, blockquotes, emphasis, inline code, bullets
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^>\s+/gm, "")
    .replace(/^[-*+]\s+/gm, "")
    .replace(/[*_~]+/g, "")
    // Emoji & variation selectors / ZWJ
    .replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

function pickPreferredVoice(targetLang: string): SpeechSynthesisVoice | null {
  if (!hasSpeechSynthesis() || typeof window.speechSynthesis.getVoices !== "function") {
    return null;
  }
  const voices = window.speechSynthesis.getVoices();
  if (!voices || voices.length === 0) return null;

  const exact = voices.find(
    (v) => v.lang.toLowerCase() === targetLang.toLowerCase()
  );
  if (exact) return exact;

  const langPrefix = targetLang.split("-")[0]?.toLowerCase() ?? "";
  if (langPrefix) {
    const partial = voices.find((v) =>
      v.lang.toLowerCase().startsWith(`${langPrefix}-`) ||
      v.lang.toLowerCase() === langPrefix
    );
    if (partial) return partial;
  }
  return null;
}

function mapRecognitionError(code?: string): SpeechErrorKind | null {
  if (!code || code === "aborted") return null;
  if (code === "not-allowed" || code === "service-not-allowed") {
    return "not-allowed";
  }
  if (code === "no-speech") return "no-speech";
  if (code === "network") return "network";
  return "other";
}

export interface UseSpeechResult {
  sttSupported: boolean;
  ttsSupported: boolean;
  isListening: boolean;
  speakingId: string | null;
  sttError: SpeechErrorKind | null;
  clearSttError: () => void;
  startListening: (onTranscript: (text: string, isFinal: boolean) => void) => void;
  stopListening: () => void;
  speakMessage: (messageId: string, text: string) => void;
  stopSpeaking: () => void;
}

export function useSpeech(locale: Locale): UseSpeechResult {
  const sttSupported = React.useSyncExternalStore(
    subscribeNoop,
    () => getSpeechCtor() !== null,
    () => false
  );

  const ttsSupported = React.useSyncExternalStore(
    subscribeNoop,
    () => hasSpeechSynthesis(),
    () => false
  );

  const [listeningLocale, setListeningLocale] = React.useState<Locale | null>(null);
  const [speakingState, setSpeakingState] = React.useState<{
    id: string;
    locale: Locale;
  } | null>(null);
  const [sttErrorState, setSttErrorState] = React.useState<{
    kind: SpeechErrorKind;
    locale: Locale;
  } | null>(null);
  const recognitionRef = React.useRef<SpeechRecognitionInstance | null>(null);
  const speakingSessionRef = React.useRef(0);

  const isListening = listeningLocale === locale;
  const speakingId =
    speakingState && speakingState.locale === locale ? speakingState.id : null;
  const sttError =
    sttErrorState && sttErrorState.locale === locale ? sttErrorState.kind : null;

  const clearSttError = React.useCallback(() => {
    setSttErrorState(null);
  }, []);

  const stopListening = React.useCallback(() => {
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    if (rec) {
      try {
        rec.stop();
      } catch {
        // ignore already stopped
      }
    }
    setListeningLocale(null);
  }, []);

  const startListening = React.useCallback(
    (onTranscript: (text: string, isFinal: boolean) => void) => {
      const Ctor = getSpeechCtor();
      if (!Ctor) return;

      stopListening();
      setSttErrorState(null);

      const rec = new Ctor();
      rec.lang = locale === "hi" ? "hi-IN" : "en-IN";
      rec.interimResults = true;
      rec.continuous = false;
      rec.maxAlternatives = 1;

      rec.onresult = (event) => {
        let combined = "";
        let anyFinal = false;
        for (let i = 0; i < event.results.length; i += 1) {
          const item = event.results[i];
          const piece = item?.[0]?.transcript ?? "";
          if (piece) {
            combined = combined ? `${combined} ${piece.trim()}` : piece.trim();
          }
          if (item?.isFinal) {
            anyFinal = true;
          }
        }
        if (combined) {
          onTranscript(combined, anyFinal);
        }
      };

      rec.onerror = (ev) => {
        const mapped = mapRecognitionError(ev?.error);
        if (mapped) {
          setSttErrorState({ kind: mapped, locale });
        }
        recognitionRef.current = null;
        setListeningLocale(null);
      };

      rec.onend = () => {
        if (recognitionRef.current === rec) {
          recognitionRef.current = null;
        }
        setListeningLocale(null);
      };

      recognitionRef.current = rec;
      try {
        rec.start();
        setListeningLocale(locale);
      } catch {
        recognitionRef.current = null;
        setListeningLocale(null);
        setSttErrorState({ kind: "other", locale });
      }
    },
    [locale, stopListening]
  );

  const stopSpeaking = React.useCallback(() => {
    speakingSessionRef.current += 1;
    if (hasSpeechSynthesis()) {
      window.speechSynthesis.cancel();
    }
    setSpeakingState(null);
  }, []);

  const speakMessage = React.useCallback(
    (messageId: string, rawText: string) => {
      if (!hasSpeechSynthesis()) return;
      const cleaned = stripTextForSpeech(rawText);
      if (!cleaned) return;

      speakingSessionRef.current += 1;
      const token = speakingSessionRef.current;
      window.speechSynthesis.cancel();

      const targetLang = locale === "hi" ? "hi-IN" : "en-IN";
      const utter = new SpeechSynthesisUtterance(cleaned);
      utter.lang = targetLang;
      const voice = pickPreferredVoice(targetLang);
      if (voice) {
        try {
          utter.voice = voice;
        } catch {
          // Fall back to default browser voice if assignment is rejected
        }
      }
      utter.rate = 0.96;

      utter.onend = () => {
        if (speakingSessionRef.current === token) {
          setSpeakingState(null);
        }
      };
      utter.onerror = () => {
        if (speakingSessionRef.current === token) {
          setSpeakingState(null);
        }
      };

      setSpeakingState({ id: messageId, locale });
      window.speechSynthesis.speak(utter);
    },
    [locale]
  );

  // Stop external SpeechRecognition and speechSynthesis when language changes or component unmounts
  React.useEffect(() => {
    return () => {
      const rec = recognitionRef.current;
      recognitionRef.current = null;
      if (rec) {
        try {
          rec.stop();
        } catch {
          // ignore
        }
      }
      if (hasSpeechSynthesis()) {
        window.speechSynthesis.cancel();
      }
    };
  }, [locale]);

  return {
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
  };
}
