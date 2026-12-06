"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertCircle,
  Camera,
  Check,
  Lightbulb,
  ShieldCheck,
  Sparkles,
  Trash2,
  WifiOff,
} from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useI18n } from "@/i18n/i18n-context";
import type { DiseaseDiagnosis } from "@/lib/ai/disease-schema";
import { useAuthSession } from "@/lib/auth/use-auth-session";
import {
  ImagePrepError,
  prepareLeafImageForUpload,
  type PreparedLeafImage,
} from "@/lib/image/strip-exif";
import { useAppStore } from "@/stores/app-store";
import {
  Button,
  CropCombobox,
  ErrorRetry,
  FileDropzone,
  Glass,
  HeadlineDot,
} from "@/components/ui";
import { DiseaseResultCards } from "./disease-result-cards";

type AnalysisStatus = "idle" | "uploading" | "analysing" | "ready" | "failed";

interface ApiDiseaseSuccess {
  ok: true;
  demo: boolean;
  provider: string;
  result: DiseaseDiagnosis;
}

export function DiseaseWorkspace() {
  const { locale, t } = useI18n();
  const dp = t.diseasePage;
  const auth = useAuthSession();
  const isGuestOrAnon =
    auth.status === "guest" || auth.status === "anonymous";
  const prefersReduced = useReducedMotion();

  const storeCrop = useAppStore((s) => s.crop);
  const setStoreCrop = useAppStore((s) => s.setCrop);
  const photoConsent = useAppStore((s) => s.consentFlags.photo);
  const setConsentFlag = useAppStore((s) => s.setConsentFlag);

  const [selectedCrop, setSelectedCrop] = React.useState(storeCrop);
  const [status, setStatus] = React.useState<AnalysisStatus>("idle");
  const [failedReason, setFailedReason] = React.useState<"busy" | "rate_limit" | null>(
    null
  );
  const [prepared, setPrepared] = React.useState<PreparedLeafImage | null>(null);
  const [fileError, setFileError] = React.useState<string | null>(null);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [diagnosis, setDiagnosis] = React.useState<{
    result: DiseaseDiagnosis;
    isDemo: boolean;
  } | null>(null);
  const [isOffline, setIsOffline] = React.useState(false);

  const cameraInputRef = React.useRef<HTMLInputElement | null>(null);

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

  const handleDeletePhoto = () => {
    if (cameraInputRef.current) {
      cameraInputRef.current.value = "";
    }
    setPrepared(null);
    setDiagnosis(null);
    setFileError(null);
    setFormError(null);
    setStatus("idle");
  };

  const handleFileSelected = async (file: File | null) => {
    if (!file) {
      handleDeletePhoto();
      return;
    }

    setFileError(null);
    setFormError(null);
    setDiagnosis(null);
    setStatus("uploading");

    try {
      const processed = await prepareLeafImageForUpload(file);
      setPrepared(processed);
      setStatus("idle");
    } catch (err) {
      setPrepared(null);
      setStatus("idle");
      if (err instanceof ImagePrepError) {
        if (err.code === "unsupported_file") {
          setFileError(dp.unsupportedFileError);
          return;
        }
        if (err.code === "file_too_large") {
          setFileError(dp.fileTooLargeError);
          return;
        }
      }
      setFileError(dp.decodeFailedError);
    }
  };

  const runAnalysis = async (demoScenario?: "normal" | "low_confidence") => {
    if (isGuestOrAnon || auth.status === "loading") {
      return;
    }
    if (!selectedCrop) {
      setFormError(dp.cropRequiredError);
      return;
    }
    if (!photoConsent) {
      setFormError(dp.consentRequiredError);
      return;
    }
    if (!prepared) {
      setFormError(dp.dropTitle);
      return;
    }
    if (isOffline) {
      setFormError(dp.offlineNotice);
      return;
    }

    setFormError(null);
    setFileError(null);
    setFailedReason(null);
    setStatus("analysing");

    try {
      const res = await fetch("/api/disease", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          crop: selectedCrop,
          locale,
          imageBase64: prepared.imageBase64,
          mimeType: prepared.mimeType,
          fileSizeBytes: prepared.fileSizeBytes,
          demoScenario,
        }),
      });

      if (!res.ok) {
        const errJson = (await res.json().catch(() => null)) as {
          code?: string;
          error?: string;
        } | null;
        if (
          res.status === 429 ||
          errJson?.code === "RATE_LIMIT" ||
          errJson?.error === "RATE_LIMIT"
        ) {
          setFailedReason("rate_limit");
        } else {
          setFailedReason("busy");
        }
        setStatus("failed");
        return;
      }

      const data: unknown = await res.json();
      if (
        typeof data === "object" &&
        data !== null &&
        "ok" in data &&
        (data as ApiDiseaseSuccess).ok === true
      ) {
        const typed = data as ApiDiseaseSuccess;
        setDiagnosis({ result: typed.result, isDemo: typed.demo });
        setStatus("ready");
      } else {
        setFailedReason("busy");
        setStatus("failed");
      }
    } catch {
      setFailedReason("busy");
      setStatus("failed");
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <Glass variant="frost" diaryLines className="p-5 sm:p-7">
        <p className="eyebrow">{dp.eyebrow}</p>
        <h1 className="mt-1 font-display text-2xl font-extrabold text-ink sm:text-3xl">
          <HeadlineDot text={dp.title} dotSize="lg" />
        </h1>
        <p className="mt-2 max-w-2xl text-base text-ink-muted">{dp.subtitle}</p>
      </Glass>

      {/* Offline warning */}
      {isOffline && (
        <Glass
          variant="frost"
          role="alert"
          className="border border-warn/40 bg-white/90 p-4"
        >
          <div className="flex items-center gap-2.5 text-sm font-semibold text-warn">
            <WifiOff className="h-4 w-4 shrink-0" strokeWidth={1.6} />
            <span>{dp.offlineNotice}</span>
          </div>
        </Glass>
      )}

      {/* Step 1: Crop + Consent + Tips */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Glass variant="frost" className="flex flex-col gap-4 p-5 sm:p-6 lg:col-span-7">
          <div>
            <p className="mb-1.5 text-xs font-semibold tracking-wider uppercase text-ink-muted">
              {dp.cropLabel}
            </p>
            <CropCombobox
              ariaLabel={dp.cropLabel}
              value={selectedCrop}
              onChange={(next) => {
                if (!next) return;
                setSelectedCrop(next);
                setStoreCrop(next);
                setFormError(null);
              }}
            />
          </div>

          <label className="flex min-h-[44px] cursor-pointer items-start gap-3 rounded-2xl border border-ink/15 bg-white/65 p-3.5 text-sm text-ink transition-colors hover:bg-white">
            <input
              type="checkbox"
              checked={photoConsent}
              onChange={(e) => {
                setConsentFlag("photo", e.target.checked);
                setFormError(null);
              }}
              className="mt-0.5 h-5 w-5 shrink-0 accent-[#08090B]"
            />
            <span className="leading-snug font-medium">{dp.consentLabel}</span>
          </label>

          <p className="flex items-center gap-1.5 text-xs text-ink-muted">
            <ShieldCheck className="h-4 w-4 shrink-0 text-ink" strokeWidth={1.5} />
            <span>{dp.privacyNote}</span>
          </p>
        </Glass>

        <Glass variant="blue" className="flex flex-col justify-center gap-2.5 p-5 sm:p-6 lg:col-span-5">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-full border border-ink/15 bg-white">
              <Lightbulb className="h-4 w-4 text-ink" strokeWidth={1.6} />
            </span>
            <h2 className="font-display text-lg font-bold text-ink">
              {dp.tipsTitle}
            </h2>
          </div>
          <p className="text-base font-semibold leading-relaxed text-ink">
            {dp.tipsLine}
          </p>
        </Glass>
      </div>

      {/* Upload / Camera Capture & Camera Preview with Scanner */}
      <Glass variant="frost" className="flex flex-col gap-4 p-5 sm:p-6">
        {isGuestOrAnon && (
          <div
            data-testid="disease-guest-signin-cta"
            className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-ink/12 bg-white/85 px-4 py-3"
          >
            <p className="text-sm font-semibold text-ink">
              {t.foundation.aiSignInPrompt}
            </p>
            <Link href="/login?next=/disease">
              <Button type="button" variant="primary" size="sm">
                {t.foundation.aiSignInCta}
              </Button>
            </Link>
          </div>
        )}

        <p
          data-testid="disease-upload-consent-line"
          className="text-xs font-medium text-ink-muted"
        >
          {dp.aiUploadConsentLine}
        </p>

        <FileDropzone
          accept="image/jpeg,image/png,image/webp"
          selectedFileName={prepared?.originalName ?? null}
          onFileSelect={handleFileSelected}
          onClear={handleDeletePhoto}
          title={dp.dropTitle}
          hint={dp.dropHint}
          browseLabel={dp.browseBtn}
          clearLabel={dp.deletePhotoBtn}
        />

        {/* Hidden camera capture input + explicit camera button */}
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture="environment"
          className="sr-only"
          aria-label={dp.cameraBtn}
          onChange={(e) => {
            const file = e.target.files?.item(0) ?? null;
            void handleFileSelected(file);
          }}
        />

        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            variant="secondary"
            onClick={() => cameraInputRef.current?.click()}
          >
            <Camera className="h-4 w-4" strokeWidth={1.5} />
            <span>{dp.cameraBtn}</span>
          </Button>

          {prepared && !isGuestOrAnon && (
            <>
              <Button
                type="button"
                variant="primary"
                loading={status === "analysing"}
                disabled={isOffline || status === "uploading"}
                onClick={() => void runAnalysis("normal")}
              >
                <Sparkles className="h-4 w-4" strokeWidth={1.5} />
                <span>{dp.analyzeBtn}</span>
              </Button>

              <Button
                type="button"
                variant="secondary"
                disabled={isOffline || status === "analysing" || status === "uploading"}
                onClick={() => void runAnalysis("low_confidence")}
              >
                <span>{dp.testLowConfidenceBtn}</span>
              </Button>

              <Button
                type="button"
                variant="secondary"
                onClick={handleDeletePhoto}
                className="border-warn/40 text-warn hover:bg-white"
              >
                <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                <span>{dp.deletePhotoBtn}</span>
              </Button>
            </>
          )}
        </div>

        {/* Status messages: uploading / errors */}
        {status === "uploading" && (
          <div className="rounded-2xl border border-ink/12 bg-blue-soft/45 px-4 py-3 text-sm font-medium text-ink">
            {dp.uploadingLabel}
          </div>
        )}

        {(fileError || formError) && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-2xl border border-warn/45 bg-white/90 px-4 py-3 text-sm font-semibold text-warn"
          >
            <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.6} />
            <span>{fileError ?? formError}</span>
          </div>
        )}

        {/* Leaf Preview + Liquid Shimmer Scanning Overlay */}
        {prepared && (
          <div className="relative overflow-hidden rounded-[24px] border border-ink/15 bg-white/75 p-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-ink/15 bg-blue-soft/75 px-2.5 py-0.5 font-semibold text-ink">
                <Check className="h-3.5 w-3.5" strokeWidth={2} />
                <span>{dp.exifStrippedBadge}</span>
              </span>
              <span className="tabular-nums">
                {prepared.width}×{prepared.height}px •{" "}
                {Math.max(1, Math.round(prepared.fileSizeBytes / 1024))} KB
              </span>
            </div>

            <div className="relative mx-auto max-h-[320px] w-full max-w-md overflow-hidden rounded-2xl border border-ink/12 bg-ivory">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={prepared.previewDataUrl}
                alt={prepared.originalName}
                className="max-h-[320px] w-full object-contain"
              />

              {status === "analysing" && (
                <div
                  aria-live="polite"
                  className="absolute inset-0 flex flex-col items-center justify-center bg-ivory/35 backdrop-blur-[2px]"
                >
                  {!prefersReduced && (
                    <motion.div
                      aria-hidden="true"
                      initial={{ y: "-100%" }}
                      animate={{ y: "100%" }}
                      transition={{
                        duration: 1.5,
                        repeat: Infinity,
                        ease: "easeInOut",
                      }}
                      className="pointer-events-none absolute inset-x-0 h-20"
                      style={{
                        background:
                          "linear-gradient(to bottom, transparent, rgba(168,201,200,0.45), rgba(205,242,43,0.42), transparent)",
                      }}
                    />
                  )}
                  <span className="glass-ink relative z-10 px-4 py-2 text-xs font-semibold text-white">
                    {dp.analysingLabel}
                  </span>
                </div>
              )}
            </div>
          </div>
        )}
      </Glass>

      {/* Failed state with retry / rate limit */}
      {status === "failed" && failedReason === "rate_limit" && (
        <Glass
          variant="frost"
          role="status"
          data-testid="disease-rate-limit-banner"
          className="flex items-center gap-2.5 border border-warn/40 bg-white/90 px-4 py-3 text-sm font-semibold text-ink"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-warn" strokeWidth={1.6} />
          <span>{t.foundation.aiRateLimitMessage}</span>
        </Glass>
      )}

      {status === "failed" && failedReason !== "rate_limit" && (
        <ErrorRetry
          message={t.foundation.aiBusyMessage}
          retryLabel={t.foundation.aiRetryBtn}
          onRetry={() => void runAnalysis("normal")}
        />
      )}

      {/* Results */}
      {status === "ready" && diagnosis && (
        <DiseaseResultCards
          t={t}
          locale={locale}
          result={diagnosis.result}
          isDemo={diagnosis.isDemo}
        />
      )}
    </div>
  );
}
