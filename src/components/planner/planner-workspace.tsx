"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  BookmarkCheck,
  HelpCircle,
  Info,
  Printer,
  Sparkles,
} from "lucide-react";
import { useToday } from "@/hooks/use-today";
import { useI18n } from "@/i18n/i18n-context";
import { useAuthSession } from "@/lib/auth/use-auth-session";
import { getDistricts, resolveCropId } from "@/lib/data";
import { db } from "@/lib/dexie";
import {
  extractDiaryPrefills,
  runSeasonPlanner,
  type AreaUnit,
  type DiaryCropPrefill,
  type PlannerOutput,
  type RiskPreference,
  type WaterAvailability,
} from "@/lib/engine";
import { formatInr } from "@/lib/format";
import {
  daysBetweenIsoDates,
  formatDateForLocale,
  getCropsInSeason,
  getNextSeason,
  getNextSeasonStartDate,
  getSeasonLabel,
  getSeasonYearSpan,
  type SeasonId,
} from "@/lib/season";
import type { Expense, Season } from "@/lib/types";
import { useAppStore } from "@/stores/app-store";
import { Shimmer } from "@/components/motion";
import {
  AIDisclaimer,
  Button,
  ConfidenceBadge,
  DemoDataChip,
  ErrorRetry,
  Glass,
  HeadlineDot,
  SegmentedControl,
  SkeletonCard,
} from "@/components/ui";
import { PlannerCompareTable } from "./planner-compare-table";
import { HowRiskDrawer, WhyRankingDrawer } from "./planner-drawers";
import { InViewMount } from "./in-view-mount";
import { PlannerWizard, type WizardCropEntry } from "./planner-wizard";
import { RankedCropCard } from "./ranked-crop-card";

const OpportunityRiskChart = dynamic(
  () =>
    import("./opportunity-risk-chart").then((m) => m.OpportunityRiskChart),
  {
    ssr: false,
    loading: () => <Shimmer rounded="card" className="h-[280px] w-full" />,
  }
);

export const PLANNER_REPORT_SNAPSHOT_KEY = "farmerdiary-planner-report-snapshot";

function buildDefaultCropEntries(
  seasonId: SeasonId,
  prefills: ReadonlyMap<string, DiaryCropPrefill>
): WizardCropEntry[] {
  const candidates = getCropsInSeason(seasonId).slice(0, 3);
  const fallback = candidates.length > 0 ? candidates : ["wheat", "gram", "mustard"];
  return fallback.map((cropId) => {
    const prefill = prefills.get(cropId);
    return {
      cropId,
      yieldPerAcre:
        prefill?.expectedYieldPerAcre !== undefined
          ? String(prefill.expectedYieldPerAcre)
          : "",
      costPerAcre:
        prefill?.costPerAcre !== undefined ? String(prefill.costPerAcre) : "",
      yieldSource: prefill?.yieldSource,
      costSource: prefill?.costSource,
    };
  });
}

function parseOptionalPositive(raw: string): number | undefined {
  if (!raw.trim()) return undefined;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

function parseOptionalNonNegative(raw: string): number | undefined {
  if (!raw.trim()) return undefined;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}

export function PlannerWorkspace() {
  const router = useRouter();
  const { locale, t } = useI18n();
  const pp = t.plannerPage;
  const auth = useAuthSession();
  const isGuestOrAnon =
    auth.status === "guest" || auth.status === "anonymous";
  const { today, season, nextSeason, nextSeasonStartDate } = useToday();

  const storeState = useAppStore((s) => s.state);
  const storeDistrict = useAppStore((s) => s.district);
  const geoLocation = useAppStore((s) => s.geoLocation);
  const demoMode = useAppStore((s) => s.demoMode);

  const [seasonHorizon, setSeasonHorizon] = React.useState<"next" | "following">(
    "next"
  );

  const targetSeason = React.useMemo(
    () =>
      seasonHorizon === "next"
        ? nextSeason
        : getNextSeason(nextSeasonStartDate),
    [seasonHorizon, nextSeason, nextSeasonStartDate]
  );

  const targetStartDate = React.useMemo(
    () =>
      seasonHorizon === "next"
        ? nextSeasonStartDate
        : getNextSeasonStartDate(nextSeasonStartDate),
    [seasonHorizon, nextSeasonStartDate]
  );

  const startsInDays = React.useMemo(
    () => daysBetweenIsoDates(today, targetStartDate),
    [today, targetStartDate]
  );

  const [stateCode, setStateCode] = React.useState(
    () => storeState || "mp"
  );
  const [districtCode, setDistrictCode] = React.useState(
    () => storeDistrict || "bhopal"
  );
  const [areaRaw, setAreaRaw] = React.useState("3");
  const [unit, setUnit] = React.useState<AreaUnit>("acre");
  const [water, setWater] = React.useState<WaterAvailability>("mixed");
  const [riskPreference, setRiskPreference] =
    React.useState<RiskPreference>("balanced");

  const [diarySeasons, setDiarySeasons] = React.useState<ReadonlyArray<Season>>(
    []
  );
  const [diaryExpenses, setDiaryExpenses] = React.useState<
    ReadonlyArray<Expense>
  >([]);
  const [diaryLoaded, setDiaryLoaded] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    Promise.all([
      db.seasons.toArray().catch(() => []),
      db.expenses.toArray().catch(() => []),
    ]).then(([s, e]) => {
      if (!active) return;
      setDiarySeasons(s);
      setDiaryExpenses(e);
      setDiaryLoaded(true);
    });
    return () => {
      active = false;
    };
  }, []);

  const diaryPrefills = React.useMemo(
    () => extractDiaryPrefills(diarySeasons, diaryExpenses),
    [diarySeasons, diaryExpenses]
  );

  const [crops, setCrops] = React.useState<ReadonlyArray<WizardCropEntry>>(() =>
    buildDefaultCropEntries(targetSeason.id, new Map())
  );

  const [wizardCollapsed, setWizardCollapsed] = React.useState(false);
  const [output, setOutput] = React.useState<PlannerOutput | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [aiSummary, setAiSummary] = React.useState<{
    mode: "basic" | "live";
    text: string;
  } | null>(null);
  const [aiLoading, setAiLoading] = React.useState(false);
  const [aiError, setAiError] = React.useState<"busy" | "rate_limit" | null>(
    null
  );
  const [explainRetryTick, setExplainRetryTick] = React.useState(0);

  const [whyOpen, setWhyOpen] = React.useState(false);
  const [riskOpen, setRiskOpen] = React.useState(false);
  const [toastMsg, setToastMsg] = React.useState<string | null>(null);
  const [planSaved, setPlanSaved] = React.useState(false);

  const runAnalysis = React.useCallback(
    async (
      overrideCrops?: ReadonlyArray<WizardCropEntry>,
      overrideRiskPref?: RiskPreference,
      collapseOnFinish = false
    ) => {
      setLoading(true);
      setError(null);
      const cropList = overrideCrops ?? crops;
      const areaNum = Math.max(0.1, Number(areaRaw) || 0);

      try {
        const res = await runSeasonPlanner(
          {
            today,
            planningSeason: targetSeason.id,
            state: stateCode,
            district: districtCode,
            area: areaNum,
            unit,
            water,
            riskPreference: overrideRiskPref ?? riskPreference,
            crops: cropList.map((c) => ({
              cropId: c.cropId,
              expectedYieldPerAcre: parseOptionalPositive(c.yieldPerAcre),
              costPerAcre: parseOptionalNonNegative(c.costPerAcre),
              yieldSource: c.yieldSource,
              costSource: c.costSource,
            })),
          },
          {
            mode: demoMode ? "demo" : "live",
            diarySeasons,
            diaryExpenses,
            coords: geoLocation
              ? { lat: geoLocation.latitude, lon: geoLocation.longitude }
              : undefined,
          }
        );
        setOutput(res);
        if (collapseOnFinish) {
          setWizardCollapsed(true);
        }
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Planner load error");
      } finally {
        setLoading(false);
      }
    },
    [
      crops,
      areaRaw,
      today,
      targetSeason.id,
      stateCode,
      districtCode,
      geoLocation,
      unit,
      water,
      riskPreference,
      demoMode,
      diarySeasons,
      diaryExpenses,
    ]
  );

  // When switching between [Next season] and [The one after] or initial Diary load, refresh defaults + run
  const lastSeasonIdRef = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (!diaryLoaded) return;
    if (lastSeasonIdRef.current !== targetSeason.id) {
      lastSeasonIdRef.current = targetSeason.id;
      const defaults = buildDefaultCropEntries(targetSeason.id, diaryPrefills);
      setCrops(defaults);
      void runAnalysis(defaults, riskPreference, false);
    }
  }, [diaryLoaded, targetSeason.id, diaryPrefills, riskPreference, runAnalysis]);

  // Re-fetch plain-language summary whenever output, locale, or auth changes
  React.useEffect(() => {
    if (!output || output.crops.length === 0 || auth.status !== "authenticated") {
      return;
    }
    const activeOutput = output;
    let active = true;
    async function fetchExplanation() {
      setAiLoading(true);
      setAiError(null);
      try {
        const res = await fetch("/api/planner/explain", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            locale,
            planningSeasonLabel: activeOutput.planningSeasonLabel,
            areaAcres: activeOutput.areaAcres,
            water: activeOutput.water,
            riskPreference: activeOutput.riskPreference,
            rankingFormula: activeOutput.rankingFormula,
            demo: activeOutput.demo,
            crops: activeOutput.crops.map((c) => ({
              cropId: c.cropId,
              cropName: locale === "hi" ? c.cropNameHi : c.cropNameEn,
              rank: c.rank,
              potentialIndex: c.potentialIndex,
              overallRisk: c.risk.overall,
              riskBand: c.risk.band,
              riskCategories: c.risk.categories.map((cat) => ({
                id: cat.id,
                score: cat.score,
                band: cat.band,
                basis: cat.basis,
                reason: cat.reason,
              })),
              coveragePct: c.risk.coveragePct,
              confidence: c.market.confidence,
              method: c.market.method,
              marketRange: c.market.range,
              profitPerAcreRange:
                c.profit.status === "ready" ? c.profit.perAcreRange : null,
              mspLabel: c.market.msp.available
                ? c.market.msp.label
                : pp.mspNotLoaded,
            })),
          }),
        });
        if (!res.ok) {
          const errJson = (await res.json().catch(() => null)) as {
            code?: string;
            error?: string;
          } | null;
          if (active) {
            if (
              res.status === 429 ||
              errJson?.code === "RATE_LIMIT" ||
              errJson?.error === "RATE_LIMIT"
            ) {
              setAiError("rate_limit");
            } else {
              setAiError("busy");
            }
          }
          return;
        }
        const json = (await res.json()) as {
          ok?: boolean;
          mode?: "basic" | "live";
          summary?: string;
        };
        if (active && json.ok && json.summary) {
          setAiSummary({
            mode: json.mode === "live" ? "live" : "basic",
            text: json.summary,
          });
        }
      } catch {
        if (active) {
          setAiSummary(null);
          setAiError("busy");
        }
      } finally {
        if (active) setAiLoading(false);
      }
    }
    void fetchExplanation();
    return () => {
      active = false;
    };
  }, [output, locale, pp.mspNotLoaded, auth.status, explainRetryTick]);

  const handleRiskPreferenceChange = (nextPref: RiskPreference) => {
    setRiskPreference(nextPref);
    if (output) {
      void runAnalysis(crops, nextPref, false);
    }
  };

  const handleInlineYieldChange = (cropId: string, val: string) => {
    const nextCrops = crops.map((c) =>
      c.cropId === cropId
        ? { ...c, yieldPerAcre: val, yieldSource: "user" as const }
        : c
    );
    setCrops(nextCrops);
    void runAnalysis(nextCrops, riskPreference, false);
  };

  const handleInlineCostChange = (cropId: string, val: string) => {
    const nextCrops = crops.map((c) =>
      c.cropId === cropId
        ? { ...c, costPerAcre: val, costSource: "user" as const }
        : c
    );
    setCrops(nextCrops);
    void runAnalysis(nextCrops, riskPreference, false);
  };

  const handleSavePlanToDiary = async () => {
    if (!output || output.crops.length === 0) return;
    const top = output.crops[0];
    const yearSpan = getSeasonYearSpan(targetSeason, targetStartDate);
    const topName = locale === "hi" ? top.cropNameHi : top.cropNameEn;
    const seasonTitle =
      locale === "hi"
        ? `${getSeasonLabel(targetSeason, targetStartDate, "hi")} · ${topName}`
        : `${getSeasonLabel(targetSeason, targetStartDate, "en")} · ${topName}`;

    const entry = crops.find((c) => c.cropId === top.cropId);
    const yieldPerAcre = parseOptionalPositive(entry?.yieldPerAcre ?? "");
    const costPerAcre = parseOptionalNonNegative(entry?.costPerAcre ?? "");

    const newSeason: Season = {
      id: `plan-${Date.now()}`,
      name: seasonTitle,
      crop: resolveCropId(top.cropId),
      seasonType: targetSeason.id,
      year: yearSpan,
      areaAcres: output.areaAcres,
      ...(yieldPerAcre !== undefined
        ? { expectedYieldQtl: Math.round(yieldPerAcre * output.areaAcres) }
        : {}),
      totalSeasonCost:
        costPerAcre !== undefined
          ? Math.round(costPerAcre * output.areaAcres)
          : 0,
      status: "planned",
      createdAt: new Date().toISOString(),
    };

    await db.seasons.put(newSeason);
    setPlanSaved(true);
    setToastMsg(pp.planSavedToast);
    window.setTimeout(() => setToastMsg(null), 5000);
  };

  const handlePrintReport = () => {
    if (!output) return;
    try {
      const distName =
        getDistricts(stateCode).find((d) => d.code === districtCode)?.[
          locale === "hi" ? "nameHi" : "nameEn"
        ] ?? districtCode;
      window.localStorage.setItem(
        PLANNER_REPORT_SNAPSHOT_KEY,
        JSON.stringify({
          output,
          aiSummary,
          districtName: distName,
        })
      );
    } catch {
      // ignore storage quota errors
    }
    router.push("/planner/report");
  };

  const formattedToday = formatDateForLocale(today, locale, "full");
  const currentSeasonLabel = getSeasonLabel(season, today, locale);
  const planningSeasonLabel = getSeasonLabel(
    targetSeason,
    targetStartDate,
    locale
  );

  const topCrop = output?.crops[0] ?? null;
  const topCropName = topCrop
    ? locale === "hi"
      ? topCrop.cropNameHi
      : topCrop.cropNameEn
    : "";

  const showDemoBanner = output ? output.demo : demoMode;

  return (
    <div className="flex flex-col gap-6">
      {/* Persistent Demo Banner whenever any source is demo (Rule 17) */}
      {showDemoBanner && (
        <Glass
          variant="clear"
          data-testid="planner-demo-banner"
          className="flex items-center justify-between gap-3 border border-ink/20 px-4 py-3 text-sm font-bold text-ink"
        >
          <div className="flex items-center gap-2">
            <DemoDataChip label={t.foundation.demoChip} />
            <span>{pp.demoBanner}</span>
          </div>
        </Glass>
      )}

      {/* Header + Date/Season Context Card */}
      <Glass variant="frost" diaryLines className="p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="eyebrow">{pp.eyebrow}</p>
            <h1 className="mt-1 font-display text-2xl font-extrabold text-ink sm:text-3xl">
              <HeadlineDot text={pp.title} dotSize="lg" />
            </h1>
            <p className="mt-2 max-w-2xl text-base text-ink-muted">
              {pp.subtitle}
            </p>
          </div>
          <span className="rounded-full border border-ink/15 bg-blue-soft/80 px-3 py-1 text-xs font-semibold text-ink">
            {pp.generalCalendarTag}
          </span>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-ink/12 pt-4">
          <p
            data-testid="planner-context-line"
            className="text-sm font-semibold text-ink"
          >
            {pp.todayLabel}:{" "}
            <span className="font-extrabold">{formattedToday}</span> ·{" "}
            {pp.currentLabel}:{" "}
            <span className="font-extrabold">{currentSeasonLabel}</span>.{" "}
            {pp.planningForLabel}:{" "}
            <span className="font-extrabold">{planningSeasonLabel}</span> ·{" "}
            <span className="rounded-full border border-ink/15 bg-blue-soft px-2.5 py-0.5 text-xs font-bold tabular-nums">
              {pp.startsInPrefix} {startsInDays} {pp.daysSuffix}
            </span>
          </p>

          <SegmentedControl<"next" | "following">
            layoutId="planner-season-horizon"
            ariaLabel={pp.planningForLabel}
            value={seasonHorizon}
            onChange={setSeasonHorizon}
            options={[
              { value: "next", label: pp.seasonPickNext },
              { value: "following", label: pp.seasonPickFollowing },
            ]}
          />
        </div>
      </Glass>

      {/* Input Wizard */}
      <PlannerWizard
        planningSeason={targetSeason.id}
        stateCode={stateCode}
        districtCode={districtCode}
        onLocationChange={(s, d) => {
          setStateCode(s);
          setDistrictCode(d);
        }}
        areaRaw={areaRaw}
        onAreaChange={setAreaRaw}
        unit={unit}
        onUnitChange={setUnit}
        water={water}
        onWaterChange={setWater}
        riskPreference={riskPreference}
        onRiskPreferenceChange={handleRiskPreferenceChange}
        crops={crops}
        onCropsChange={setCrops}
        diaryPrefills={diaryPrefills}
        collapsed={wizardCollapsed}
        onToggleCollapse={() => setWizardCollapsed((prev) => !prev)}
        hasResults={Boolean(output)}
        loading={loading}
        onAnalyse={() => void runAnalysis(crops, riskPreference, true)}
      />

      {/* States: Initial Loading / Error / Results */}
      {loading && !output ? (
        <div className="flex flex-col gap-4">
          <Glass variant="frost" className="p-5 text-sm font-bold text-ink">
            {pp.loadingMessage}
          </Glass>
          <SkeletonCard className="min-h-[200px]" />
        </div>
      ) : error && !output ? (
        <ErrorRetry
          message={pp.errorLoadMessage}
          retryLabel={pp.retryBtn}
          onRetry={() => void runAnalysis()}
        />
      ) : output && topCrop ? (
        <div className="flex flex-col gap-6">
          {/* Top Pick Card */}
          <Glass
            variant="frost"
            data-testid="planner-top-card"
            className="flex flex-col gap-4 p-5 sm:p-6"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full border border-ink/30 bg-lime" />
                  <h2 className="font-display text-xl font-extrabold text-ink sm:text-2xl">
                    {pp.topPickHeading.replace("{crop}", topCropName)}
                  </h2>
                </div>
                <p className="mt-1 text-sm font-medium text-ink-muted">
                  {topCrop.market.reason}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {output.fromCache && (
                  <span className="rounded-full border border-ink/15 bg-blue-soft px-2.5 py-0.5 text-xs font-bold text-ink">
                    {pp.cachedTag}
                  </span>
                )}
                {topCrop.priceDemo && (
                  <DemoDataChip label={t.foundation.demoChip} />
                )}
                <ConfidenceBadge
                  level={topCrop.market.confidence}
                  label={topCrop.market.confidence}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-[18px] border border-ink/12 bg-white/75 p-3.5">
                <p className="eyebrow">{pp.expectedPriceLabel}</p>
                <p className="mt-1 font-display text-xl font-extrabold tabular-nums text-ink">
                  {topCrop.market.range
                    ? `${formatInr(topCrop.market.range.low, locale)}–${formatInr(topCrop.market.range.high, locale)}/qtl`
                    : pp.riskNotEnoughData}
                </p>
              </div>

              <div className="rounded-[18px] border border-ink/12 bg-white/75 p-3.5">
                <p className="eyebrow">{pp.overallRiskLabel}</p>
                <p className="mt-1 font-display text-xl font-extrabold tabular-nums text-ink">
                  {topCrop.risk.overall !== null && topCrop.risk.band
                    ? `${topCrop.risk.overall}/100 (${pp.riskBands[topCrop.risk.band]})`
                    : pp.riskNotEnoughData}
                </p>
              </div>

              {topCrop.profit.status === "ready" ? (
                <>
                  <div className="rounded-[18px] border border-ink/12 bg-white/75 p-3.5">
                    <p className="eyebrow">{pp.profitPerAcreLabel}</p>
                    <p className="mt-1 font-display text-xl font-extrabold tabular-nums text-ink">
                      {formatInr(topCrop.profit.perAcreRange.low, locale)}–
                      {formatInr(topCrop.profit.perAcreRange.high, locale)}
                    </p>
                  </div>
                  <div className="rounded-[18px] border border-ink/12 bg-white/75 p-3.5">
                    <p className="eyebrow">{pp.profitTotalAreaLabel}</p>
                    <p className="mt-1 font-display text-xl font-extrabold tabular-nums text-ink">
                      {formatInr(topCrop.profit.totalRange.low, locale)}–
                      {formatInr(topCrop.profit.totalRange.high, locale)}
                    </p>
                  </div>
                </>
              ) : (
                <div className="rounded-[18px] border border-ink/12 bg-white/75 p-3.5 sm:col-span-2">
                  <p className="eyebrow">{pp.profitPerAcreLabel}</p>
                  <p className="mt-1 text-sm font-bold text-ink-muted">
                    {pp.profitNeedsInputsNote}
                  </p>
                </div>
              )}
            </div>

            <AIDisclaimer
              showPrefix={false}
              text={locale === "hi" ? t.foundation.aiBannerHi : t.foundation.aiBanner}
            />
          </Glass>

          {/* AI Plain-Language Explanation */}
          <Glass
            variant="blue"
            data-testid="planner-ai-summary"
            className="flex flex-col gap-2.5 p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-ink" strokeWidth={1.6} />
                <h3 className="font-display text-base font-extrabold text-ink">
                  {pp.aiSummaryTitle}
                </h3>
              </div>
              {aiSummary && (
                <span className="rounded-full border border-ink/15 bg-white px-2.5 py-0.5 text-[11px] font-bold text-ink">
                  {aiSummary.mode === "live"
                    ? pp.aiLiveModeBadge
                    : pp.aiBasicModeBadge}
                </span>
              )}
            </div>
            {isGuestOrAnon ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm font-medium text-ink">
                  {t.foundation.aiSignInPrompt}
                </p>
                <Link href="/login?next=/planner">
                  <Button type="button" variant="primary" size="sm">
                    {t.foundation.aiSignInCta}
                  </Button>
                </Link>
              </div>
            ) : aiError === "rate_limit" ? (
              <p className="text-sm font-semibold text-ink">
                {t.foundation.aiRateLimitMessage}
              </p>
            ) : aiError === "busy" ? (
              <ErrorRetry
                message={t.foundation.aiBusyMessage}
                retryLabel={t.foundation.aiRetryBtn}
                onRetry={() => setExplainRetryTick((n) => n + 1)}
              />
            ) : (
              <p className="text-sm font-medium text-ink whitespace-pre-line">
                {aiLoading
                  ? pp.aiLoadingText
                  : (aiSummary?.text ?? "")
                      .replace(t.foundation.aiBanner, "")
                      .replace(t.foundation.aiBannerHi, "")
                      .trim()}
              </p>
            )}
          </Glass>

          {/* Opportunity vs Risk Scatter Chart + Accessible Table */}
          <InViewMount placeholderClassName="min-h-[340px] w-full">
            <OpportunityRiskChart crops={output.crops} />
          </InViewMount>

          {/* Ranked Crop Cards (4 tabs each) */}
          <div className="flex flex-col gap-4">
            {output.crops.map((crop, idx) => {
              const formEntry = crops.find((e) => e.cropId === crop.cropId);
              return (
                <RankedCropCard
                  key={crop.cropId}
                  crop={crop}
                  planningSeason={output.planningSeason}
                  yieldInputValue={formEntry?.yieldPerAcre ?? ""}
                  costInputValue={formEntry?.costPerAcre ?? ""}
                  onInlineYieldChange={handleInlineYieldChange}
                  onInlineCostChange={handleInlineCostChange}
                  defaultExpanded={idx === 0}
                />
              );
            })}
          </div>

          {/* Compare Table */}
          <PlannerCompareTable crops={output.crops} />

          {/* Drawers + Actions + Advisory */}
          <Glass variant="frost" className="flex flex-col gap-4 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setWhyOpen(true)}
                  data-testid="why-ranking-btn"
                >
                  <HelpCircle className="h-4 w-4" strokeWidth={1.6} />
                  <span>{pp.whyRankingBtn}</span>
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setRiskOpen(true)}
                  data-testid="how-risk-btn"
                >
                  <Info className="h-4 w-4" strokeWidth={1.6} />
                  <span>{pp.howRiskBtn}</span>
                </Button>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="primary"
                  onClick={() => void handleSavePlanToDiary()}
                  data-testid="save-plan-btn"
                >
                  <BookmarkCheck className="h-4 w-4" strokeWidth={1.7} />
                  <span>{pp.savePlanBtn}</span>
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={handlePrintReport}
                  data-testid="print-plan-btn"
                >
                  <Printer className="h-4 w-4" strokeWidth={1.6} />
                  <span>{pp.printPdfBtn}</span>
                </Button>
              </div>
            </div>

            {(toastMsg || planSaved) && (
              <div
                role="status"
                aria-live="polite"
                className="flex flex-wrap items-center gap-3 rounded-[16px] border border-ink/15 bg-blue-soft/65 px-4 py-2.5 text-sm font-bold text-ink"
              >
                <span>{toastMsg ?? pp.planSavedToast}</span>
                <Link
                  href="/diary"
                  data-testid="planner-view-diary-link"
                  className="underline underline-offset-2"
                >
                  {pp.viewInDiaryLink}
                </Link>
              </div>
            )}

            <div className="flex items-start gap-2 rounded-[16px] border border-ink/15 bg-white/75 px-3.5 py-2.5 text-xs font-semibold text-ink">
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-warn"
                strokeWidth={1.8}
              />
              <span>{pp.kvkReminder}</span>
            </div>

            <AIDisclaimer />
          </Glass>

          <WhyRankingDrawer
            open={whyOpen}
            onOpenChange={setWhyOpen}
            output={output}
          />
          <HowRiskDrawer open={riskOpen} onOpenChange={setRiskOpen} />
        </div>
      ) : null}
    </div>
  );
}
