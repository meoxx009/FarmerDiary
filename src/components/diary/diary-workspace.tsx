"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  BookOpen,
  Calculator,
  Check,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import { useI18n } from "@/i18n/i18n-context";
import { listCrops } from "@/lib/data";
import { db } from "@/lib/dexie";
import { SEASONS } from "@/lib/season";
import {
  aggregateSeasonExpenses,
  parseDiaryBackupJson,
  serializeDiaryBackup,
} from "@/lib/engine";
import type { Expense, Season } from "@/lib/types";
import { useAppStore } from "@/stores/app-store";
import { CountUp, Shimmer } from "@/components/motion";
import {
  Button,
  EmptyState,
  Glass,
  HeadlineDot,
  SelectField,
  SkeletonCard,
} from "@/components/ui";
import { DiaryDataTools } from "./diary-data-tools";
import { DiaryPageCard } from "./diary-page-card";
import { EntryForm } from "./entry-form";
import { SeasonForm } from "./season-form";

const DiaryDonutChart = dynamic(
  () => import("./diary-donut-chart").then((m) => m.DiaryDonutChart),
  {
    ssr: false,
    loading: () => <Shimmer rounded="card" className="h-[200px] w-full" />,
  }
);

interface ToastState {
  message: string;
  undoEntry?: Expense;
}

export function DiaryWorkspace() {
  const { locale, t } = useI18n();
  const d = t.diaryPage;

  const storeCrop = useAppStore((s) => s.crop);
  const crops = listCrops();

  const [loaded, setLoaded] = React.useState(false);
  const [seasons, setSeasons] = React.useState<ReadonlyArray<Season>>([]);
  const [expenses, setExpenses] = React.useState<ReadonlyArray<Expense>>([]);
  const [activeSeasonId, setActiveSeasonId] = React.useState<string>("");

  const [seasonModalMode, setSeasonModalMode] = React.useState<
    "closed" | "create" | "edit"
  >("closed");
  const [editingEntry, setEditingEntry] = React.useState<Expense | null>(null);
  const [toast, setToast] = React.useState<ToastState | null>(null);
  const toastTimerRef = React.useRef<number | null>(null);

  const showToast = React.useCallback(
    (message: string, undoEntry?: Expense) => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      setToast({ message, undoEntry });
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
        toastTimerRef.current = null;
      }, 6000);
    },
    []
  );

  React.useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const loadFromDexie = React.useCallback(async () => {
    const [storedSeasons, storedExpenses] = await Promise.all([
      db.seasons.toArray().catch(() => []),
      db.expenses.toArray().catch(() => []),
    ]);

    const sortedSeasons = [...storedSeasons].sort((a, b) =>
      (b.createdAt ?? "").localeCompare(a.createdAt ?? "")
    );
    const sortedExpenses = [...storedExpenses].sort((a, b) =>
      b.date.localeCompare(a.date)
    );

    setSeasons(sortedSeasons);
    setExpenses(sortedExpenses);
    setActiveSeasonId((prev) => {
      if (prev && sortedSeasons.some((s) => s.id === prev)) return prev;
      return sortedSeasons[0]?.id ?? "";
    });
    setLoaded(true);
  }, []);

  React.useEffect(() => {
    let active = true;
    async function init() {
      const [storedSeasons, storedExpenses] = await Promise.all([
        db.seasons.toArray().catch(() => []),
        db.expenses.toArray().catch(() => []),
      ]);
      if (!active) return;

      const sortedSeasons = [...storedSeasons].sort((a, b) =>
        (b.createdAt ?? "").localeCompare(a.createdAt ?? "")
      );
      const sortedExpenses = [...storedExpenses].sort((a, b) =>
        b.date.localeCompare(a.date)
      );

      setSeasons(sortedSeasons);
      setExpenses(sortedExpenses);
      setActiveSeasonId(sortedSeasons[0]?.id ?? "");
      setLoaded(true);
    }
    init();
    return () => {
      active = false;
    };
  }, []);

  const activeSeason = React.useMemo(
    () => seasons.find((s) => s.id === activeSeasonId) ?? seasons[0] ?? null,
    [seasons, activeSeasonId]
  );

  const seasonExpenses = React.useMemo(() => {
    if (!activeSeason) return [];
    return expenses.filter((e) => e.seasonId === activeSeason.id);
  }, [expenses, activeSeason]);

  const aggregation = React.useMemo(
    () =>
      aggregateSeasonExpenses(seasonExpenses, activeSeason?.expectedYieldQtl),
    [seasonExpenses, activeSeason?.expectedYieldQtl]
  );

  const syncSeasonTotal = React.useCallback(
    async (seasonId: string, nextExpenses: ReadonlyArray<Expense>) => {
      const subset = nextExpenses.filter((e) => e.seasonId === seasonId);
      const total = subset.reduce(
        (sum, e) => sum + (Number.isFinite(e.amount) ? e.amount : 0),
        0
      );
      await db.seasons
        .update(seasonId, { totalSeasonCost: total })
        .catch(() => undefined);
    },
    []
  );

  const handleSaveSeason = async (record: Season) => {
    const isEdit = seasons.some((s) => s.id === record.id);
    const updatedTotal = isEdit
      ? aggregateSeasonExpenses(
          expenses.filter((e) => e.seasonId === record.id)
        ).totalSpent
      : 0;
    const toStore: Season = { ...record, totalSeasonCost: updatedTotal };

    await db.seasons.put(toStore);
    await loadFromDexie();
    setActiveSeasonId(toStore.id);
    setSeasonModalMode("closed");
    showToast(isEdit ? d.savedToast : d.seasonCreatedToast);
  };

  const handleSaveEntry = async (entry: Expense, isEdit: boolean) => {
    await db.expenses.put(entry);
    const nextList = isEdit
      ? expenses.map((item) => (item.id === entry.id ? entry : item))
      : [entry, ...expenses];
    await syncSeasonTotal(entry.seasonId, nextList);
    await loadFromDexie();
    setEditingEntry(null);
    showToast(d.savedToast);
  };

  const handleDeleteEntry = async (entry: Expense) => {
    await db.expenses.delete(entry.id);
    const nextList = expenses.filter((item) => item.id !== entry.id);
    await syncSeasonTotal(entry.seasonId, nextList);
    if (editingEntry?.id === entry.id) {
      setEditingEntry(null);
    }
    await loadFromDexie();
    showToast(d.deletedToast, entry);
  };

  const handleUndoDelete = async () => {
    const target = toast?.undoEntry;
    if (!target) return;
    await db.expenses.put(target);
    await syncSeasonTotal(target.seasonId, [target, ...expenses]);
    await loadFromDexie();
    showToast(d.restoredToast);
  };

  const handleExportJson = () => {
    const payload = serializeDiaryBackup(seasons, expenses);
    const blob = new Blob([payload], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `farmerdiary-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast(d.exportSuccessToast);
  };

  const handleImportFile = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = parseDiaryBackupJson(text);
      if (!parsed) {
        showToast(d.importErrorToast);
        return;
      }
      await db.transaction("rw", db.seasons, db.expenses, async () => {
        if (parsed.seasons.length > 0) {
          await db.seasons.bulkPut([...parsed.seasons]);
        }
        if (parsed.expenses.length > 0) {
          await db.expenses.bulkPut([...parsed.expenses]);
        }
      });
      await loadFromDexie();
      if (parsed.seasons[0]) {
        setActiveSeasonId(parsed.seasons[0].id);
      }
      showToast(d.importSuccessToast);
    } catch {
      showToast(d.importErrorToast);
    }
  };

  const handleDeleteAll = async () => {
    await Promise.all([
      db.seasons.clear(),
      db.expenses.clear(),
      db.profitScenarios.clear(),
      db.buyerInterests.clear(),
      db.preferences.clear(),
    ]);
    setEditingEntry(null);
    setSeasonModalMode("closed");
    await loadFromDexie();
    showToast(d.deleteAllSuccessToast);
  };

  const profitHref = React.useMemo(() => {
    if (!activeSeason) return "/profit";
    const params = new URLSearchParams({
      crop: activeSeason.crop,
      cultivation: String(Math.round(aggregation.byCategory.cultivation)),
      sowing: String(Math.round(aggregation.byCategory.sowing)),
      harvesting: String(Math.round(aggregation.byCategory.harvesting)),
      fertilizer: String(Math.round(aggregation.byCategory.fertilizer)),
      seasonOther: String(Math.round(aggregation.byCategory.other)),
      fromDiary: "1",
    });
    return `/profit?${params.toString()}`;
  }, [activeSeason, aggregation.byCategory]);

  const reportHref = activeSeason
    ? `/diary/report?seasonId=${encodeURIComponent(activeSeason.id)}`
    : "/diary/report";

  const groupedSeasons = React.useMemo(() => {
    const groups = new Map<string, Season[]>();
    for (const s of seasons) {
      const cfg = SEASONS.find((item) => item.id === s.seasonType);
      const seasonTitle = cfg
        ? locale === "hi"
          ? cfg.nameHi
          : cfg.nameEn
        : s.seasonType;
      const groupLabel = `${seasonTitle} ${s.year}`.trim();
      const existing = groups.get(groupLabel);
      if (existing) {
        existing.push(s);
      } else {
        groups.set(groupLabel, [s]);
      }
    }
    return Array.from(groups.entries());
  }, [seasons, locale]);

  const seasonOptions = React.useMemo(
    () =>
      groupedSeasons.flatMap(([groupLabel, groupItems]) =>
        groupItems.map((s) => ({
          value: s.id,
          label: `${groupLabel} · ${s.name}`,
        }))
      ),
    [groupedSeasons]
  );

  return (
    <div className="flex flex-col gap-6">
      {/* Header banner */}
      <Glass variant="frost" diaryLines className="p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="eyebrow">{d.eyebrow}</p>
            <h1 className="mt-1 font-display text-2xl font-extrabold text-ink sm:text-3xl">
              <HeadlineDot text={d.title} dotSize="lg" />
            </h1>
            <p className="mt-2 max-w-2xl text-base text-ink-muted">
              {d.subtitle}
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-ink/15 bg-blue-soft/80 px-3 py-1 text-xs font-semibold text-ink">
            <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span>{d.offlineBadge}</span>
          </span>
        </div>

        {/* Season switcher & create/edit controls */}
        {loaded && seasons.length > 0 && (
          <div className="mt-5 flex flex-col gap-3 border-t border-ink/10 pt-4">
            <div className="flex flex-wrap items-end gap-3">
              <div className="min-w-[220px] flex-1">
                <div className="mb-1 flex flex-wrap items-center gap-2">
                  <p className="text-xs font-semibold tracking-wider uppercase text-ink-muted">
                    {d.seasonSelectLabel}
                  </p>
                  {activeSeason?.status && (
                    <span
                      data-testid="diary-season-status"
                      className="rounded-full border border-ink/15 bg-blue-soft px-2.5 py-0.5 text-[11px] font-bold text-ink"
                    >
                      {d.statusBadges[activeSeason.status]}
                    </span>
                  )}
                </div>
                <SelectField
                  ariaLabel={d.seasonSelectLabel}
                  value={activeSeason?.id ?? ""}
                  onValueChange={(id) => {
                    setActiveSeasonId(id);
                    setEditingEntry(null);
                    setSeasonModalMode("closed");
                  }}
                  options={seasonOptions}
                />
              </div>

              <Button
                type="button"
                variant="secondary"
                onClick={() =>
                  setSeasonModalMode((m) => (m === "edit" ? "closed" : "edit"))
                }
              >
                <Pencil className="h-4 w-4" strokeWidth={1.5} />
                <span>{d.editSeasonBtn}</span>
              </Button>

              <Button
                type="button"
                variant="primary"
                onClick={() =>
                  setSeasonModalMode((m) => (m === "create" ? "closed" : "create"))
                }
              >
                <Plus className="h-4 w-4" strokeWidth={1.5} />
                <span>{d.newSeasonBtn}</span>
              </Button>
            </div>

            {groupedSeasons.length > 1 && (
              <div
                aria-label={t.seasonUi.groupedSeasonsLabel}
                className="flex flex-wrap items-center gap-2"
              >
                {groupedSeasons.map(([groupLabel, items]) => (
                  <div
                    key={groupLabel}
                    className="flex flex-wrap items-center gap-1.5 rounded-full border border-ink/12 bg-white/70 px-3 py-1 text-xs"
                  >
                    <span className="font-bold text-ink">{groupLabel}:</span>
                    {items.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setActiveSeasonId(item.id);
                          setEditingEntry(null);
                          setSeasonModalMode("closed");
                        }}
                        className={
                          activeSeason?.id === item.id
                            ? "cursor-pointer rounded-full bg-blue px-2 py-0.5 font-semibold text-ink"
                            : "cursor-pointer rounded-full px-2 py-0.5 text-ink-muted hover:text-ink"
                        }
                      >
                        {item.name}
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Glass>

      {!loaded ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <SkeletonCard className="min-h-[260px]" />
          <SkeletonCard className="min-h-[260px]" />
        </div>
      ) : seasonModalMode !== "closed" ? (
        <SeasonForm
          key={seasonModalMode === "edit" ? activeSeason?.id : "new-season"}
          t={t}
          locale={locale}
          crops={crops}
          initialSeason={seasonModalMode === "edit" ? activeSeason : null}
          defaultCropId={storeCrop}
          onSave={handleSaveSeason}
          onCancel={() => setSeasonModalMode("closed")}
        />
      ) : !activeSeason ? (
        <div className="flex flex-col gap-5">
          <Glass variant="frost" className="p-6">
            <EmptyState
              icon={BookOpen}
              message={d.emptySeasonsTitle}
              action={
                <Button
                  type="button"
                  variant="primary"
                  onClick={() => setSeasonModalMode("create")}
                >
                  <Plus className="h-4 w-4" strokeWidth={1.5} />
                  <span>{d.emptySeasonsAction}</span>
                </Button>
              }
            />
          </Glass>
          <DiaryDataTools
            t={t}
            onExportJson={handleExportJson}
            onImportFile={handleImportFile}
            onDeleteAll={handleDeleteAll}
          />
        </div>
      ) : (
        <>
          {/* Summary + Category Donut */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <Glass variant="blue" className="p-5 sm:p-6 lg:col-span-5">
              <p className="eyebrow">{d.seasonTotalLabel}</p>
              <p className="key-number mt-2 text-ink">
                ₹<CountUp value={Math.round(aggregation.totalSpent)} />
              </p>

              <div className="mt-4 grid grid-cols-2 gap-3 border-t border-ink/12 pt-4">
                <div>
                  <p className="text-xs font-medium text-ink-muted">
                    {d.entryCountLabel}
                  </p>
                  <p className="mt-0.5 font-display text-xl font-bold tabular-nums text-ink">
                    {aggregation.entryCount}
                  </p>
                </div>

                <div>
                  <p className="text-xs font-medium text-ink-muted">
                    {d.costPerQuintalLabel}
                  </p>
                  {aggregation.costPerQuintal !== null ? (
                    <p className="mt-0.5 font-display text-xl font-bold tabular-nums text-ink">
                      ₹{Math.round(aggregation.costPerQuintal).toLocaleString("en-IN")}
                    </p>
                  ) : (
                    <p className="mt-1 text-xs text-ink-muted">
                      {d.addYieldHint}
                    </p>
                  )}
                </div>
              </div>

              <div className="mt-5 flex flex-wrap gap-2.5">
                <Link
                  href={profitHref}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-ink bg-lime px-4 py-2 text-sm font-semibold text-ink transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                >
                  <Calculator className="h-4 w-4" strokeWidth={1.5} />
                  <span>{d.useInProfitBtn}</span>
                </Link>

                <Link
                  href={reportHref}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-ink/20 bg-white/80 px-4 py-2 text-sm font-semibold text-ink transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                >
                  <Printer className="h-4 w-4" strokeWidth={1.5} />
                  <span>{d.printReportBtn}</span>
                </Link>
              </div>
            </Glass>

            <Glass variant="frost" className="p-5 sm:p-6 lg:col-span-7">
              <h2 className="font-display text-lg font-bold text-ink">
                {d.totalsTitle}
              </h2>
              <div className="mt-3">
                <DiaryDonutChart
                  shares={aggregation.categoryShares}
                  categories={d.categories}
                  emptyLabel={d.donutEmpty}
                />
              </div>
            </Glass>
          </div>

          {/* Entry Form + Signature Khata Diary Page */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
            <div className="lg:col-span-5">
              <EntryForm
                key={editingEntry?.id ?? "new-entry"}
                t={t}
                seasonId={activeSeason.id}
                cropId={activeSeason.crop}
                editingEntry={editingEntry}
                onSave={handleSaveEntry}
                onCancelEdit={() => setEditingEntry(null)}
              />
            </div>

            <div className="lg:col-span-7">
              <DiaryPageCard
                t={t}
                season={activeSeason}
                entries={seasonExpenses}
                onEditEntry={(entry) => setEditingEntry(entry)}
                onDeleteEntry={handleDeleteEntry}
              />
            </div>
          </div>

          {/* Export / Import / Delete All */}
          <DiaryDataTools
            t={t}
            onExportJson={handleExportJson}
            onImportFile={handleImportFile}
            onDeleteAll={handleDeleteAll}
          />
        </>
      )}

      {/* Floating glass-ink toast with optional Undo */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-24 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 glass-ink px-4 py-2.5 text-sm font-medium text-white shadow-lg lg:bottom-8"
        >
          <Check className="h-4 w-4 text-lime" strokeWidth={2} />
          <span>{toast.message}</span>
          {toast.undoEntry && (
            <button
              type="button"
              onClick={handleUndoDelete}
              className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 rounded-full bg-lime px-3 py-1 text-xs font-bold text-ink transition-transform active:scale-95"
            >
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={2} />
              <span>{d.undoBtn}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
