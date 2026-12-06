"use client";

import * as React from "react";
import { AlertCircle, BookmarkCheck, Share2, Trash2 } from "lucide-react";
import { useToday } from "@/hooks/use-today";
import { useI18n } from "@/i18n/i18n-context";
import { getCropById, isQuintalCrop } from "@/lib/data/crops";
import { getDistricts } from "@/lib/data/locations";
import { listAllMandis } from "@/lib/data/mandis";
import { getHistory, type CityMandiPriceRow } from "@/lib/data/prices";
import { getMspForCrop } from "@/lib/data/msp";
import { db, type ProfitScenarioRecord } from "@/lib/dexie";
import {
  aggregateSeasonExpenses,
  breakdown,
  compare,
  forecastSeries,
  suggest,
  type SeasonCostByCategory,
} from "@/lib/engine";
import type { PriceSeries } from "@/lib/types";
import {
  formatDateForLocale,
  getSeasonLabel,
  getSeasonYearSpan,
} from "@/lib/season";
import { formatInr } from "@/lib/format";
import { useAppStore } from "@/stores/app-store";
import { Button } from "@/components/ui/button";
import { CropCombobox } from "@/components/ui/crop-combobox";
import { Glass } from "@/components/ui/glass";
import { HeadlineDot } from "@/components/ui/headline-dot";
import { Input, Label } from "@/components/ui/input";
import { CityProfitCard, type CityFormValues } from "./city-profit-card";
import { ProfitReceiptCard } from "./profit-receipt-card";
import {
  ProfitSuggestionCard,
  type ProfitHistoryInsight,
} from "./profit-suggestion-card";
import {
  SeasonCostCard,
  type SeasonCostFormValues,
} from "./season-cost-card";

const EMPTY_SEASON_COST: SeasonCostFormValues = {
  cultivation: "0",
  sowing: "0",
  harvesting: "0",
  fertilizer: "0",
  seasonOther: "0",
};

function subscribeLocationSearch(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("popstate", callback);
  return () => window.removeEventListener("popstate", callback);
}

function getLocationSearchSnapshot(): string {
  return typeof window === "undefined" ? "" : window.location.search;
}

function getLocationSearchServerSnapshot(): string {
  return "";
}

function parseSafeNumber(raw: string): number {
  if (raw.trim() === "") return 0;
  const n = Number(raw);
  return Number.isFinite(n) ? n : 0;
}

function toNonNegativeParam(raw: string | null): string {
  if (!raw) return "0";
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? String(n) : "0";
}

function resolveCityDisplayName(
  stateCode: string,
  districtCode: string,
  locale: "en" | "hi"
): string {
  const districts = getDistricts(stateCode);
  const found =
    districts.find((d) => d.code === districtCode) ??
    getDistricts("").find((d) => d.code === districtCode);
  if (found) {
    return locale === "hi" ? found.nameHi : found.nameEn;
  }
  return districtCode;
}

export function ProfitCalculator() {
  const { locale, t } = useI18n();
  const p = t.profitPage;
  const { today, season: currentSeason } = useToday();

  const storeCropId = useAppStore((s) => s.crop);
  const setCrop = useAppStore((s) => s.setCrop);
  const storeState = useAppStore((s) => s.state);
  const storeDistrict = useAppStore((s) => s.district);
  const demoMode = useAppStore((s) => s.demoMode);
  const profitCityBMode = useAppStore((s) => s.profitCityBMode);
  const setProfitCityBMode = useAppStore((s) => s.setProfitCityBMode);
  const storedCityBState = useAppStore((s) => s.profitCityBState);
  const storedCityBDistrict = useAppStore((s) => s.profitCityBDistrict);
  const setProfitCityBLocation = useAppStore((s) => s.setProfitCityBLocation);

  const searchStr = React.useSyncExternalStore(
    subscribeLocationSearch,
    getLocationSearchSnapshot,
    getLocationSearchServerSnapshot
  );
  const urlParams = React.useMemo(() => {
    const sp = new URLSearchParams(searchStr);
    const reqCrop = sp.get("crop");
    const validCrop = reqCrop && getCropById(reqCrop) ? reqCrop : null;
    const fromDiary = sp.get("fromDiary") === "1";
    const fromMini = sp.get("fromMini") === "1";
    const diaryCosts: SeasonCostFormValues = fromDiary
      ? {
          cultivation: toNonNegativeParam(sp.get("cultivation")),
          sowing: toNonNegativeParam(sp.get("sowing")),
          harvesting: toNonNegativeParam(sp.get("harvesting")),
          fertilizer: toNonNegativeParam(sp.get("fertilizer")),
          seasonOther: toNonNegativeParam(sp.get("seasonOther")),
        }
      : EMPTY_SEASON_COST;

    const pickNonNeg = (key: string): string | null => {
      const raw = sp.get(key);
      if (raw === null || raw.trim() === "") return null;
      const n = Number(raw);
      return Number.isFinite(n) && n >= 0 ? String(n) : null;
    };

    return {
      validCrop,
      fromDiary,
      diaryCosts,
      fromMini,
      miniPrice: pickNonNeg("price"),
      miniQty: pickNonNeg("qty"),
      miniTransport: pickNonNeg("transport"),
      miniCommissionPct: pickNonNeg("commissionPct"),
      miniMandiFeePct: pickNonNeg("mandiFeePct"),
      miniShrinkagePct: pickNonNeg("shrinkagePct"),
      miniLoadingPerQtl: pickNonNeg("loadingPerQtl"),
    };
  }, [searchStr]);

  const [cropOverride, setCropOverride] = React.useState<string | null>(null);
  const cropId = cropOverride ?? urlParams.validCrop ?? storeCropId;
  const activeCropMeta = getCropById(cropId);
  const supportsQuintalProfit = isQuintalCrop(activeCropMeta);

  // City A defaults from user location (or Bhopal, MP fallback)
  const [cityAStateOverride, setCityAStateOverride] = React.useState<string | null>(null);
  const [cityADistrictOverride, setCityADistrictOverride] = React.useState<string | null>(null);
  const cityAState = cityAStateOverride ?? (storeState || "mp");
  const cityADistrict = cityADistrictOverride ?? (storeDistrict || "bhopal");

  // City B defaults from persisted store (or Indore/Bhopal fallback)
  const cityBState = storedCityBState || "mp";
  const cityBDistrict =
    storedCityBDistrict || (cityADistrict === "indore" ? "bhopal" : "indore");

  const [customQuantityRaw, setCustomQuantityRaw] = React.useState<string | null>(
    null
  );
  const quantityRaw = customQuantityRaw ?? urlParams.miniQty ?? "10";
  const setQuantityRaw = React.useCallback((val: string) => {
    setCustomQuantityRaw(val);
  }, []);

  const defaultCityAForm = React.useMemo<CityFormValues>(
    () => ({
      price: urlParams.miniPrice ?? "2485",
      distanceKm: "12",
      tripTransportTotal: urlParams.miniTransport ?? "500",
      loadingPerQtl: urlParams.miniLoadingPerQtl ?? "20",
      commissionPct: urlParams.miniCommissionPct ?? "2",
      mandiFeePct: urlParams.miniMandiFeePct ?? "1",
      shrinkagePct: urlParams.miniShrinkagePct ?? "1",
      otherSellingPerQtl: "0",
    }),
    [
      urlParams.miniPrice,
      urlParams.miniTransport,
      urlParams.miniLoadingPerQtl,
      urlParams.miniCommissionPct,
      urlParams.miniMandiFeePct,
      urlParams.miniShrinkagePct,
    ]
  );

  const [customCityAForm, setCustomCityAForm] =
    React.useState<CityFormValues | null>(null);
  const cityAForm = customCityAForm ?? defaultCityAForm;
  const setCityAForm = React.useCallback(
    (updater: (prev: CityFormValues) => CityFormValues) => {
      setCustomCityAForm((prev) => updater(prev ?? defaultCityAForm));
    },
    [defaultCityAForm]
  );

  const [cityBForm, setCityBForm] = React.useState<CityFormValues>({
    price: "2560",
    distanceKm: "65",
    tripTransportTotal: "1000",
    loadingPerQtl: "20",
    commissionPct: "2",
    mandiFeePct: "1",
    shrinkagePct: "1",
    otherSellingPerQtl: "0",
  });

  const [selectedMandiAId, setSelectedMandiAId] = React.useState<string | null>(null);
  const [selectedMandiAModal, setSelectedMandiAModal] = React.useState<number | null>(null);
  const [priceAEdited, setPriceAEdited] = React.useState(false);

  const [selectedMandiBId, setSelectedMandiBId] = React.useState<string | null>(null);
  const [selectedMandiBModal, setSelectedMandiBModal] = React.useState<number | null>(null);
  const [priceBEdited, setPriceBEdited] = React.useState(false);

  const [customSeasonCostForm, setCustomSeasonCostForm] =
    React.useState<SeasonCostFormValues | null>(null);
  const seasonCostForm: SeasonCostFormValues =
    customSeasonCostForm ??
    (urlParams.fromDiary ? urlParams.diaryCosts : EMPTY_SEASON_COST);

  const [diaryNotice, setDiaryNotice] = React.useState<string | null>(null);
  const effectiveDiaryNotice =
    diaryNotice ?? (urlParams.fromDiary ? p.diaryImportedNotice : null);
  const [toastText, setToastText] = React.useState<string | null>(null);
  const [savedScenarios, setSavedScenarios] = React.useState<
    ReadonlyArray<ProfitScenarioRecord>
  >([]);
  const [cityASeriesState, setCityASeriesState] = React.useState<{
    key: string;
    series: PriceSeries | null;
  } | null>(null);

  const seriesRequestKey = `${cropId}:${selectedMandiAId ?? ""}:${demoMode}`;

  React.useEffect(() => {
    let active = true;
    const mandiTarget = selectedMandiAId;
    if (!mandiTarget) {
      return;
    }
    const mode = demoMode ? "demo" : "live";
    getHistory(cropId, mandiTarget, 1, mode)
      .then((series) => {
        if (active) setCityASeriesState({ key: seriesRequestKey, series });
      })
      .catch(() => {
        if (active) setCityASeriesState({ key: seriesRequestKey, series: null });
      });
    return () => {
      active = false;
    };
  }, [cropId, selectedMandiAId, demoMode, seriesRequestKey]);

  const cityASeries =
    cityASeriesState?.key === seriesRequestKey ? cityASeriesState.series : null;

  React.useEffect(() => {
    db.profitScenarios
      .orderBy("createdAt")
      .reverse()
      .toArray()
      .then((list) => setSavedScenarios(list))
      .catch(() => undefined);
  }, []);

  const showToast = React.useCallback((msg: string) => {
    setToastText(msg);
    window.setTimeout(() => setToastText(null), 3500);
  }, []);

  const lastAutoKeyARef = React.useRef<string | null>(null);
  const lastAutoKeyBRef = React.useRef<string | null>(null);

  const handleRowsLoadedA = React.useCallback(
    (rows: ReadonlyArray<CityMandiPriceRow>, contextKey: string) => {
      if (rows.length === 0) {
        setSelectedMandiAId(null);
        setSelectedMandiAModal(null);
        return;
      }
      const existing = rows.find((r) => r.mandiId === selectedMandiAId);
      const topRow = rows.reduce((best, r) => (r.modal > best.modal ? r : best), rows[0]);
      const target = existing ?? topRow;

      if (lastAutoKeyARef.current !== contextKey || !existing) {
        const skipInitialMiniPrice =
          lastAutoKeyARef.current === null &&
          urlParams.fromMini &&
          urlParams.miniPrice !== null;
        lastAutoKeyARef.current = contextKey;
        setSelectedMandiAId(target.mandiId);
        setSelectedMandiAModal(target.modal);
        if (skipInitialMiniPrice) {
          setPriceAEdited(true);
        } else {
          setPriceAEdited(false);
          setCityAForm((prev) => ({ ...prev, price: String(target.modal) }));
        }
      }
    },
    [selectedMandiAId, urlParams.fromMini, urlParams.miniPrice, setCityAForm]
  );

  const handleRowsLoadedB = React.useCallback(
    (rows: ReadonlyArray<CityMandiPriceRow>, contextKey: string) => {
      if (rows.length === 0) {
        setSelectedMandiBId(null);
        setSelectedMandiBModal(null);
        return;
      }
      const existing = rows.find((r) => r.mandiId === selectedMandiBId);
      const topRow = rows.reduce((best, r) => (r.modal > best.modal ? r : best), rows[0]);
      const target = existing ?? topRow;

      if (lastAutoKeyBRef.current !== contextKey || !existing) {
        lastAutoKeyBRef.current = contextKey;
        setSelectedMandiBId(target.mandiId);
        setSelectedMandiBModal(target.modal);
        setPriceBEdited(false);
        setCityBForm((prev) => ({ ...prev, price: String(target.modal) }));
      }
    },
    [selectedMandiBId]
  );

  const handleSelectMandiA = (row: CityMandiPriceRow) => {
    setSelectedMandiAId(row.mandiId);
    setSelectedMandiAModal(row.modal);
    setPriceAEdited(false);
    setCityAForm((prev) => ({ ...prev, price: String(row.modal) }));
  };

  const handleSelectMandiB = (row: CityMandiPriceRow) => {
    setSelectedMandiBId(row.mandiId);
    setSelectedMandiBModal(row.modal);
    setPriceBEdited(false);
    setCityBForm((prev) => ({ ...prev, price: String(row.modal) }));
  };

  const handleCityAFieldChange = (
    field: keyof CityFormValues,
    value: string
  ) => {
    setCityAForm((prev) => ({ ...prev, [field]: value }));
    if (field === "price") {
      const numeric = parseSafeNumber(value);
      setPriceAEdited(
        selectedMandiAModal !== null && numeric !== selectedMandiAModal
      );
    }
  };

  const handleCityBFieldChange = (
    field: keyof CityFormValues,
    value: string
  ) => {
    setCityBForm((prev) => ({ ...prev, [field]: value }));
    if (field === "price") {
      const numeric = parseSafeNumber(value);
      setPriceBEdited(
        selectedMandiBModal !== null && numeric !== selectedMandiBModal
      );
    }
  };

  const handleCopyChargesFromA = () => {
    setCityBForm((prev) => ({
      ...prev,
      loadingPerQtl: cityAForm.loadingPerQtl,
      commissionPct: cityAForm.commissionPct,
      mandiFeePct: cityAForm.mandiFeePct,
      shrinkagePct: cityAForm.shrinkagePct,
      otherSellingPerQtl: cityAForm.otherSellingPerQtl,
    }));
    showToast(p.copiedChargesToast);
  };

  const handleImportFromDiary = async () => {
    const [matchingSeasons, cropExpenses] = await Promise.all([
      db.seasons.where("crop").equals(cropId).toArray().catch(() => []),
      db.expenses.where("crop").equals(cropId).toArray().catch(() => []),
    ]);

    const currentYearSpan = getSeasonYearSpan(currentSeason, today);
    const exactSeasons = matchingSeasons.filter(
      (s) => s.seasonType === currentSeason.id && s.year === currentYearSpan
    );
    const typeSeasons =
      exactSeasons.length > 0
        ? exactSeasons
        : matchingSeasons.filter((s) => s.seasonType === currentSeason.id);
    const activeSeasonIds = new Set(typeSeasons.map((s) => s.id));
    const entries =
      activeSeasonIds.size > 0
        ? cropExpenses.filter((e) => activeSeasonIds.has(e.seasonId))
        : cropExpenses;

    if (entries.length === 0) {
      setDiaryNotice(p.diaryEmptyNotice);
      return;
    }

    const summary = aggregateSeasonExpenses(entries);
    setCustomSeasonCostForm({
      cultivation: String(Math.round(summary.byCategory.cultivation)),
      sowing: String(Math.round(summary.byCategory.sowing)),
      harvesting: String(Math.round(summary.byCategory.harvesting)),
      fertilizer: String(Math.round(summary.byCategory.fertilizer)),
      seasonOther: String(Math.round(summary.byCategory.other)),
    });
    setDiaryNotice(p.diaryImportedNotice);
  };

  // Validate raw inputs
  const isCompare = profitCityBMode === "compare";

  const seasonCostByCategory = React.useMemo<SeasonCostByCategory>(
    () => ({
      cultivation: Math.max(0, parseSafeNumber(seasonCostForm.cultivation)),
      sowing: Math.max(0, parseSafeNumber(seasonCostForm.sowing)),
      harvesting: Math.max(0, parseSafeNumber(seasonCostForm.harvesting)),
      fertilizer: Math.max(0, parseSafeNumber(seasonCostForm.fertilizer)),
      other: Math.max(0, parseSafeNumber(seasonCostForm.seasonOther)),
    }),
    [seasonCostForm]
  );
  const seasonCostTotal =
    (seasonCostByCategory.cultivation ?? 0) +
    (seasonCostByCategory.sowing ?? 0) +
    (seasonCostByCategory.harvesting ?? 0) +
    (seasonCostByCategory.fertilizer ?? 0) +
    (seasonCostByCategory.other ?? 0);

  const quantity = parseSafeNumber(quantityRaw);

  const bdA = React.useMemo(
    () =>
      breakdown({
        price: parseSafeNumber(cityAForm.price),
        quantity,
        commissionPct: parseSafeNumber(cityAForm.commissionPct) / 100,
        mandiFeePct: parseSafeNumber(cityAForm.mandiFeePct) / 100,
        shrinkagePct: parseSafeNumber(cityAForm.shrinkagePct) / 100,
        tripTransportTotal: parseSafeNumber(cityAForm.tripTransportTotal),
        loadingPerQtl: parseSafeNumber(cityAForm.loadingPerQtl),
        otherSellingPerQtl: parseSafeNumber(cityAForm.otherSellingPerQtl),
        seasonCost: seasonCostTotal,
        seasonCostByCategory,
      }),
    [cityAForm, quantity, seasonCostTotal, seasonCostByCategory]
  );

  const bdB = React.useMemo(
    () =>
      isCompare
        ? breakdown({
            price: parseSafeNumber(cityBForm.price),
            quantity,
            commissionPct: parseSafeNumber(cityBForm.commissionPct) / 100,
            mandiFeePct: parseSafeNumber(cityBForm.mandiFeePct) / 100,
            shrinkagePct: parseSafeNumber(cityBForm.shrinkagePct) / 100,
            tripTransportTotal: parseSafeNumber(cityBForm.tripTransportTotal),
            loadingPerQtl: parseSafeNumber(cityBForm.loadingPerQtl),
            otherSellingPerQtl: parseSafeNumber(cityBForm.otherSellingPerQtl),
            seasonCost: seasonCostTotal,
            seasonCostByCategory,
          })
        : null,
    [isCompare, cityBForm, quantity, seasonCostTotal, seasonCostByCategory]
  );

  const validationError = React.useMemo(() => {
    const activeStrings: string[] = [
      quantityRaw,
      ...Object.values(cityAForm),
      ...Object.values(seasonCostForm),
      ...(isCompare ? Object.values(cityBForm) : []),
    ];
    for (const raw of activeStrings) {
      if (raw.trim() !== "" && Number(raw) < 0) {
        return p.validationNegative;
      }
    }

    const pctList = [
      parseSafeNumber(cityAForm.commissionPct),
      parseSafeNumber(cityAForm.mandiFeePct),
      parseSafeNumber(cityAForm.shrinkagePct),
      ...(isCompare
        ? [
            parseSafeNumber(cityBForm.commissionPct),
            parseSafeNumber(cityBForm.mandiFeePct),
            parseSafeNumber(cityBForm.shrinkagePct),
          ]
        : []),
    ];
    if (pctList.some((v) => v < 0 || v > 100)) {
      return p.validationPercent;
    }

    if (!bdA.valid) {
      if (bdA.reason === "invalid_percent") return p.validationPercentSum;
      if (bdA.reason === "negative_input") return p.validationNegative;
      return p.validationPriceOrQty;
    }
    if (bdB && !bdB.valid) {
      if (bdB.reason === "invalid_percent") return p.validationPercentSum;
      if (bdB.reason === "negative_input") return p.validationNegative;
      return p.validationPriceOrQty;
    }
    return null;
  }, [quantityRaw, cityAForm, cityBForm, seasonCostForm, isCompare, bdA, bdB, p]);

  const compareResult = React.useMemo(() => compare(bdA, bdB), [bdA, bdB]);
  const suggestionResult = React.useMemo(() => suggest(bdA, bdB), [bdA, bdB]);

  const historyInsight = React.useMemo<ProfitHistoryInsight | null>(() => {
    if (!bdA.valid) return null;
    const validDays = (cityASeries?.points ?? []).filter(
      (pt) => pt.modal !== null && Number.isFinite(pt.modal)
    ).length;
    if (validDays >= 14 && cityASeries) {
      const fc = forecastSeries(cityASeries, 7);
      const day7 = fc.days[fc.days.length - 1];
      return {
        status: "ready",
        rangeLow: day7 ? Math.round(day7.low) : Math.round(bdA.netPerQuintal),
        rangeHigh: day7 ? Math.round(day7.high) : Math.round(bdA.netPerQuintal),
        confidence: fc.confidence,
        reason: fc.reason,
      };
    }

    const latestRate = selectedMandiAModal ?? Math.round(parseSafeNumber(cityAForm.price));
    const mspRec = getMspForCrop(cropId);
    const reason =
      mspRec && mspRec.pricePerQuintal !== null
        ? `${p.notEnoughHistoryYet} — Latest ₹${latestRate}/qtl vs MSP ₹${mspRec.pricePerQuintal}/qtl.`
        : `${p.notEnoughHistoryYet} — Latest ₹${latestRate}/qtl (MSP: Abhi data nahi mila).`;
    return {
      status: "insufficient",
      rangeLow: latestRate,
      rangeHigh: latestRate,
      confidence: "Low",
      reason,
    };
  }, [bdA, cityASeries, selectedMandiAModal, cityAForm.price, cropId, p.notEnoughHistoryYet]);

  const allMandis = listAllMandis();
  const cityAName = resolveCityDisplayName(cityAState, cityADistrict, locale);
  const cityBName = resolveCityDisplayName(cityBState, cityBDistrict, locale);

  const mandiAObj = allMandis.find((m) => m.id === selectedMandiAId);
  const mandiBObj = allMandis.find((m) => m.id === selectedMandiBId);
  const mandiAName = mandiAObj
    ? locale === "hi"
      ? mandiAObj.nameHi
      : mandiAObj.nameEn
    : cityAName;
  const mandiBName = mandiBObj
    ? locale === "hi"
      ? mandiBObj.nameHi
      : mandiBObj.nameEn
    : cityBName;

  const formattedToday = formatDateForLocale(today, locale);
  const seasonLabel = getSeasonLabel(currentSeason, today, locale);
  const cropName = activeCropMeta
    ? locale === "hi"
      ? activeCropMeta.nameHi
      : activeCropMeta.nameEn
    : cropId;

  const handleSaveScenario = async () => {
    if (!bdA.valid) return;
    const record: ProfitScenarioRecord = {
      id: `ps-${Date.now()}`,
      crop: cropId,
      quantity: bdA.quantity,
      mandiA: `${cityAName} (${mandiAName})`,
      mandiB: bdB && bdB.valid ? `${cityBName} (${mandiBName})` : p.singleCityScenarioTag,
      netPerQtlA: bdA.netPerQuintal,
      netPerQtlB: bdB && bdB.valid ? bdB.netPerQuintal : bdA.netPerQuintal,
      totalProfitA: bdA.profit,
      totalProfitB: bdB && bdB.valid ? bdB.profit : bdA.profit,
      mode: bdB && bdB.valid ? "compare" : "single",
      cityA: cityAName,
      cityB: bdB && bdB.valid ? cityBName : null,
      profitMarginPctA: bdA.profitMarginPct,
      profitMarginPctB: bdB && bdB.valid ? bdB.profitMarginPct : null,
      createdAt: new Date().toISOString(),
    };
    await db.profitScenarios.put(record).catch(() => undefined);
    setSavedScenarios((prev) => [record, ...prev]);
    showToast(p.savedToast);
  };

  const handleDeleteScenario = async (id: string) => {
    await db.profitScenarios.delete(id).catch(() => undefined);
    setSavedScenarios((prev) => prev.filter((s) => s.id !== id));
  };

  const handleShareSummary = async () => {
    if (!bdA.valid) return;
    const formatLedger = (label: string, bd: typeof bdA) => [
      `${label}: ${p.receiptSaleValue} ${formatInr(bd.gross)}`,
      ...bd.lines.map((l) => `- ${p.receiptLines[l.key]}: ${formatInr(l.amount)} (${l.pctOfGross.toFixed(1)}%)`),
      `= ${p.receiptNetRealisation}: ${formatInr(bd.netRealisation)} (${formatInr(bd.netPerQuintal)}/qtl)`,
      `- ${p.receiptSeasonCost}: ${formatInr(bd.seasonCost)}`,
      `= ${p.receiptActualProfit}: ${formatInr(bd.profit)} (${bd.profitMarginPct.toFixed(1)}%)`,
    ];

    const summaryLines = [
      `FARMERDIARY — ${formattedToday} (${seasonLabel})`,
      `${cropName} • ${bdA.quantity} ${p.quantityUnit}`,
      "",
      ...formatLedger(`${cityAName} (${mandiAName})`, bdA),
      ...(bdB && bdB.valid
        ? ["", ...formatLedger(`${cityBName} (${mandiBName})`, bdB)]
        : []),
    ];
    const summary = summaryLines.join("\n");

    try {
      if (navigator.share) {
        await navigator.share({ title: "FARMERDIARY", text: summary });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(summary);
      }
    } catch {
      // ignore cancelled share
    }
    showToast(p.copiedToast);
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Top Bar */}
      <Glass variant="frost" diaryLines className="p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="eyebrow">{p.eyebrow}</p>
          <span
            data-testid="profit-as-of-chip"
            className="inline-flex items-center gap-1.5 rounded-full border border-ink/15 bg-white/80 px-3 py-1 text-xs font-bold text-ink"
          >
            <span>
              {p.asOfPrefix} {formattedToday}
            </span>
            <span className="text-ink-muted">· {seasonLabel}</span>
          </span>
        </div>

        <h1 className="mt-1 font-display text-2xl font-extrabold text-ink sm:text-3xl">
          <HeadlineDot text={p.title} dotSize="lg" />
        </h1>
        <p className="mt-2 text-base text-ink-muted">{p.subtitle}</p>

        {/* Shared Crop & Quantity inputs */}
        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <Label>{p.cropLabel}</Label>
            <CropCombobox
              value={cropId}
              onChange={(nextCrop) => {
                if (!nextCrop) return;
                setCropOverride(null);
                setCrop(nextCrop);
              }}
              testId="profit-crop-combobox"
              ariaLabel={p.cropLabel}
            />
          </div>

          <div>
            <Label htmlFor="profit-quantity">{p.quantityLabel}</Label>
            <Input
              id="profit-quantity"
              data-testid="profit-quantity"
              type="number"
              min="0"
              step="0.5"
              inputMode="decimal"
              value={quantityRaw}
              onChange={(e) => setQuantityRaw(e.target.value)}
            />
          </div>
        </div>
      </Glass>

      {/* City A & City B side by side on desktop */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <CityProfitCard
          cityKey="A"
          cityTitle={p.cityATitle}
          stateCode={cityAState}
          districtCode={cityADistrict}
          cityLabel={cityAName}
          onStateChange={(nextState) => {
            if (!nextState) return;
            setCityAStateOverride(nextState);
            const dists = getDistricts(nextState);
            if (dists[0]) setCityADistrictOverride(dists[0].code);
          }}
          onDistrictChange={(nextDist) => {
            if (!nextDist) return;
            setCityADistrictOverride(nextDist);
          }}
          calculatorCropId={cropId}
          onCalculatorCropChange={(nextCrop) => {
            setCropOverride(null);
            setCrop(nextCrop);
          }}
          selectedMandiId={selectedMandiAId}
          selectedMandiModal={selectedMandiAModal}
          priceEditedByUser={priceAEdited}
          onSelectMandi={handleSelectMandiA}
          onRowsLoaded={handleRowsLoadedA}
          onResetToMandiPrice={() => {
            if (selectedMandiAModal === null) return;
            setCityAForm((prev) => ({
              ...prev,
              price: String(selectedMandiAModal),
            }));
            setPriceAEdited(false);
          }}
          formValues={cityAForm}
          onFormFieldChange={handleCityAFieldChange}
          demoMode={demoMode}
        />

        <CityProfitCard
          cityKey="B"
          cityTitle={p.cityBTitle}
          stateCode={cityBState}
          districtCode={cityBDistrict}
          cityLabel={cityBName}
          cityALabelForNoneNotice={cityAName}
          isOptional
          compareMode={profitCityBMode}
          onCompareModeChange={setProfitCityBMode}
          onStateChange={(nextState) => {
            if (nextState === null) {
              setProfitCityBMode("none");
              return;
            }
            const dists = getDistricts(nextState);
            setProfitCityBLocation(nextState, dists[0]?.code ?? "");
            setProfitCityBMode("compare");
          }}
          onDistrictChange={(nextDist) => {
            if (nextDist === null) {
              setProfitCityBMode("none");
              return;
            }
            setProfitCityBLocation(cityBState, nextDist);
            setProfitCityBMode("compare");
          }}
          calculatorCropId={cropId}
          onCalculatorCropChange={(nextCrop) => {
            setCropOverride(null);
            setCrop(nextCrop);
          }}
          selectedMandiId={selectedMandiBId}
          selectedMandiModal={selectedMandiBModal}
          priceEditedByUser={priceBEdited}
          onSelectMandi={handleSelectMandiB}
          onRowsLoaded={handleRowsLoadedB}
          onResetToMandiPrice={() => {
            if (selectedMandiBModal === null) return;
            setCityBForm((prev) => ({
              ...prev,
              price: String(selectedMandiBModal),
            }));
            setPriceBEdited(false);
          }}
          formValues={cityBForm}
          onFormFieldChange={handleCityBFieldChange}
          onCopyChargesFromA={handleCopyChargesFromA}
          demoMode={demoMode}
        />
      </div>

      {/* Shared Season Costs */}
      <SeasonCostCard
        values={seasonCostForm}
        seasonCostTotal={seasonCostTotal}
        onFieldChange={(field, val) =>
          setCustomSeasonCostForm((prev) => ({
            ...(prev ?? seasonCostForm),
            [field]: val,
          }))
        }
        onImportFromDiary={handleImportFromDiary}
        diaryNotice={effectiveDiaryNotice}
      />

      {/* Non-quintal Crop Gate OR Validation OR Results */}
      {!supportsQuintalProfit ? (
        <Glass
          variant="frost"
          role="alert"
          className="border border-warn/40 p-6"
        >
          <p className="text-base font-bold text-ink">
            {t.combobox.profitQuintalOnlyError}
          </p>
        </Glass>
      ) : validationError ? (
        <Glass variant="frost" role="alert" className="p-6">
          <div className="flex items-start gap-2.5 text-warn">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={1.8} />
            <p className="text-base font-bold text-ink">{validationError}</p>
          </div>
        </Glass>
      ) : (
        <section
          aria-labelledby="profit-results-heading"
          className="flex flex-col gap-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2
              id="profit-results-heading"
              className="font-display text-xl font-extrabold text-ink sm:text-2xl"
            >
              {p.resultsSectionTitle}
            </h2>

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={handleSaveScenario}
                data-testid="save-scenario-btn"
              >
                <BookmarkCheck className="h-4 w-4" strokeWidth={1.6} />
                <span>{p.saveScenarioBtn}</span>
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={handleShareSummary}
                data-testid="share-summary-btn"
              >
                <Share2 className="h-4 w-4" strokeWidth={1.6} />
                <span>{p.shareSummaryBtn}</span>
              </Button>
            </div>
          </div>

          {toastText && (
            <div
              role="status"
              aria-live="polite"
              className="glass-ink w-fit px-4 py-2 text-xs font-semibold"
            >
              {toastText}
            </div>
          )}

          {/* Comparison summary row when both cities are active */}
          {compareResult.mode === "compare" && (
            <Glass
              variant="blue"
              data-testid="profit-comparison-banner"
              className="flex flex-col gap-2 p-4 sm:p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm font-bold text-ink">
                  {p.comparisonDiffTitle}:{" "}
                  <span className="tabular-nums">
                    {compareResult.profitDiff >= 0 ? "+" : "-"}
                    {formatInr(Math.abs(compareResult.profitDiff))}
                  </span>
                </p>
                <p className="text-xs font-semibold tabular-nums text-ink">
                  {p.comparisonDiffMarginLabel}:{" "}
                  {compareResult.marginPctPointsDiff >= 0 ? "+" : ""}
                  {new Intl.NumberFormat(locale === "hi" ? "hi-IN" : "en-IN", {
                    maximumFractionDigits: 1,
                  }).format(compareResult.marginPctPointsDiff)}{" "}
                  {p.marginPointsSuffix}
                </p>
              </div>
              {compareResult.diffDrivenByPriceAndSellingOnly && (
                <p className="text-xs font-medium text-ink-muted">
                  {p.comparisonSameSeasonNote}
                </p>
              )}
            </Glass>
          )}

          {/* Receipt cards */}
          {bdA.valid && (
            <div
              className={
                compareResult.mode === "compare" && bdB && bdB.valid
                  ? "grid grid-cols-1 gap-5 lg:grid-cols-2"
                  : "grid grid-cols-1 gap-5"
              }
            >
              <ProfitReceiptCard
                cityKey="A"
                cityTitle={p.cityATitle}
                cityName={cityAName}
                mandiName={mandiAName}
                breakdown={bdA}
                isWinner={
                  suggestionResult.kind === "better" &&
                  suggestionResult.winner === "A"
                }
              />

              {compareResult.mode === "compare" && bdB && bdB.valid && (
                <ProfitReceiptCard
                  cityKey="B"
                  cityTitle={p.cityBTitle}
                  cityName={cityBName}
                  mandiName={mandiBName}
                  breakdown={bdB}
                  isWinner={
                    suggestionResult.kind === "better" &&
                    suggestionResult.winner === "B"
                  }
                />
              )}
            </div>
          )}

          {/* Final Suggestion */}
          <ProfitSuggestionCard
            suggestion={suggestionResult}
            cityAName={cityAName}
            cityBName={compareResult.mode === "compare" ? cityBName : null}
            formattedDate={formattedToday}
            historyInsight={historyInsight}
          />

          {/* Saved scenarios */}
          {savedScenarios.length > 0 && (
            <Glass variant="clear" className="p-5 sm:p-6">
              <h3 className="font-display text-base font-extrabold text-ink">
                {p.savedScenariosTitle}
              </h3>
              <div className="mt-3 flex flex-col gap-2">
                {savedScenarios.map((sc) => (
                  <div
                    key={sc.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-ink/12 bg-white/65 px-4 py-3 text-sm"
                  >
                    <div>
                      <p className="font-bold text-ink">
                        {sc.crop} ({sc.quantity} {p.quantityUnit}) • {sc.mandiA}
                        {sc.mode !== "single" ? ` vs ${sc.mandiB}` : ""}
                      </p>
                      <p className="text-xs tabular-nums text-ink-muted">
                        {sc.mandiA}: {formatInr(sc.totalProfitA)}
                        {sc.mode !== "single"
                          ? ` | ${sc.mandiB}: ${formatInr(sc.totalProfitB)}`
                          : ""}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteScenario(sc.id)}
                      aria-label={p.deleteLabel}
                      className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-ink/15 bg-white text-ink hover:bg-blue-soft/60"
                    >
                      <Trash2 className="h-4 w-4" strokeWidth={1.6} />
                    </button>
                  </div>
                ))}
              </div>
            </Glass>
          )}
        </section>
      )}
    </div>
  );
}
