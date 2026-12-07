"use client";

import * as React from "react";
import * as Dialog from "@radix-ui/react-dialog";
import * as Popover from "@radix-ui/react-popover";
import { Command } from "cmdk";
import { useVirtualizer } from "@tanstack/react-virtual";
import { Check, ChevronDown, Loader2, Search, X } from "lucide-react";
import {
  getHighlightParts,
  searchAndRankItems,
  type SearchableItemBase,
} from "@/lib/search/combobox-search";
import { cn } from "@/lib/utils";

export interface SearchComboboxItem<TMeta = unknown> extends SearchableItemBase {
  groupId?: string;
  meta?: TMeta;
}

export interface SearchComboboxGroup {
  id: string;
  label: string;
}

export interface SearchComboboxProps<TMeta = unknown> {
  items: ReadonlyArray<SearchComboboxItem<TMeta>>;
  groups?: ReadonlyArray<SearchComboboxGroup>;
  value: string | null;
  onChange: (
    value: string | null,
    item: SearchComboboxItem<TMeta> | null
  ) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  renderItem?: (
    item: SearchComboboxItem<TMeta>,
    ctx: {
      selected: boolean;
      highlightedLabel: React.ReactNode;
      query: string;
    }
  ) => React.ReactNode;
  allowNone?: boolean;
  noneLabel?: string;
  virtualized?: boolean;
  loading?: boolean;
  emptyText?: string;
  recentStorageKey?: string;
  recentLabel?: string;
  inSeasonGroupLabel?: string;
  categoryChips?: ReadonlyArray<{ id: string; label: string }>;
  ariaLabel?: string;
  clearAriaLabel?: string;
  testId?: string;
  className?: string;
}

function readRecentIds(storageKey?: string): string[] {
  if (!storageKey || typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(storageKey);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === "string").slice(0, 5)
      : [];
  } catch {
    return [];
  }
}

function saveRecentId(storageKey: string | undefined, value: string): string[] {
  if (!storageKey || typeof window === "undefined") return [];
  const next = [value, ...readRecentIds(storageKey).filter((v) => v !== value)].slice(
    0,
    5
  );
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

function HighlightedText({ text, query }: { text: string; query: string }) {
  const parts = getHighlightParts(text, query);
  return (
    <>
      {parts.map((part, idx) =>
        part.match ? (
          <mark
            key={idx}
            className="rounded-xs bg-blue-soft px-0.5 font-bold text-ink"
          >
            {part.text}
          </mark>
        ) : (
          <React.Fragment key={idx}>{part.text}</React.Fragment>
        )
      )}
    </>
  );
}

interface FlatRow<TMeta> {
  type: "header" | "item" | "none";
  key: string;
  headerLabel?: string;
  item?: SearchComboboxItem<TMeta>;
}

export function SearchCombobox<TMeta = unknown>({
  items,
  groups,
  value,
  onChange,
  placeholder = "Select...",
  searchPlaceholder = "Search...",
  renderItem,
  allowNone = false,
  noneLabel = "None (N/A)",
  virtualized,
  loading = false,
  emptyText = "No matching options",
  recentStorageKey,
  recentLabel = "Recent",
  inSeasonGroupLabel = "In season now",
  categoryChips,
  ariaLabel,
  clearAriaLabel = "Clear selection",
  testId,
  className,
}: SearchComboboxProps<TMeta>) {
  const [open, setOpen] = React.useState(false);
  const [isMobile, setIsMobile] = React.useState(false);
  const [rawQuery, setRawQuery] = React.useState("");
  const [debouncedQuery, setDebouncedQuery] = React.useState("");
  const [activeCategoryChip, setActiveCategoryChip] = React.useState<string>("all");
  const [recentIds, setRecentIds] = React.useState<string[]>(() =>
    readRecentIds(recentStorageKey)
  );

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(max-width: 639px)");
    const sync = () => setIsMobile(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(rawQuery);
    }, 80);
    return () => window.clearTimeout(timer);
  }, [rawQuery]);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) {
      setRawQuery("");
      setDebouncedQuery("");
    } else if (recentStorageKey) {
      setRecentIds(readRecentIds(recentStorageKey));
    }
  };

  const selectedItem = React.useMemo(
    () => (value ? items.find((i) => i.value === value) ?? null : null),
    [items, value]
  );

  const chipFilteredItems = React.useMemo(() => {
    if (activeCategoryChip === "all") return items;
    if (activeCategoryChip === "in_season") {
      return items.filter((item) => item.inSeason);
    }
    return items.filter(
      (item) =>
        item.category === activeCategoryChip || item.groupId === activeCategoryChip
    );
  }, [items, activeCategoryChip]);

  const rankedItems = React.useMemo(
    () => searchAndRankItems(chipFilteredItems, debouncedQuery),
    [chipFilteredItems, debouncedQuery]
  );

  const shouldVirtualize = virtualized ?? rankedItems.length > 100;

  const flatRows = React.useMemo<ReadonlyArray<FlatRow<TMeta>>>(() => {
    const rows: FlatRow<TMeta>[] = [];
    if (allowNone && !debouncedQuery.trim() && activeCategoryChip === "all") {
      rows.push({ type: "none", key: "__none__" });
    }

    if (debouncedQuery.trim()) {
      for (const item of rankedItems) {
        rows.push({ type: "item", key: `q:${item.value}`, item });
      }
      return rows;
    }

    const usedIds = new Set<string>();
    const recentItems = recentIds
      .map((id) => chipFilteredItems.find((item) => item.value === id))
      .filter((item): item is SearchComboboxItem<TMeta> => Boolean(item));

    if (recentItems.length > 0 && recentStorageKey) {
      rows.push({
        type: "header",
        key: "h:recent",
        headerLabel: recentLabel,
      });
      for (const item of recentItems) {
        usedIds.add(item.value);
        rows.push({ type: "item", key: `recent:${item.value}`, item });
      }
    }

    const inSeasonItems = chipFilteredItems.filter(
      (item) => item.inSeason && !usedIds.has(item.value)
    );
    if (inSeasonItems.length > 0 && activeCategoryChip !== "in_season") {
      rows.push({
        type: "header",
        key: "h:in_season",
        headerLabel: inSeasonGroupLabel,
      });
      for (const item of inSeasonItems) {
        usedIds.add(item.value);
        rows.push({ type: "item", key: `season:${item.value}`, item });
      }
    }

    if (groups && groups.length > 0) {
      for (const grp of groups) {
        const grpItems = chipFilteredItems.filter(
          (item) =>
            !usedIds.has(item.value) &&
            (item.groupId === grp.id || item.category === grp.id)
        );
        if (grpItems.length === 0) continue;
        rows.push({
          type: "header",
          key: `h:${grp.id}`,
          headerLabel: grp.label,
        });
        for (const item of grpItems) {
          usedIds.add(item.value);
          rows.push({ type: "item", key: `${grp.id}:${item.value}`, item });
        }
      }
    }

    const leftovers = chipFilteredItems.filter((item) => !usedIds.has(item.value));
    for (const item of leftovers) {
      rows.push({ type: "item", key: `rest:${item.value}`, item });
    }

    return rows;
  }, [
    allowNone,
    debouncedQuery,
    activeCategoryChip,
    rankedItems,
    recentIds,
    recentStorageKey,
    recentLabel,
    inSeasonGroupLabel,
    groups,
    chipFilteredItems,
  ]);

  const handleSelectValue = (nextItem: SearchComboboxItem<TMeta> | null) => {
    if (!nextItem) {
      onChange(null, null);
      handleOpenChange(false);
      return;
    }
    if (recentStorageKey) {
      setRecentIds(saveRecentId(recentStorageKey, nextItem.value));
    }
    onChange(nextItem.value, nextItem);
    handleOpenChange(false);
  };

  const [scrollEl, setScrollEl] = React.useState<HTMLDivElement | null>(null);
  // eslint-disable-next-line react-hooks/incompatible-library
  const rowVirtualizer = useVirtualizer({
    count: shouldVirtualize && open && scrollEl ? flatRows.length : 0,
    getScrollElement: () => scrollEl,
    estimateSize: (index) =>
      flatRows[index]?.type === "header" ? 30 : renderItem ? 72 : 52,
    overscan: 8,
  });

  React.useLayoutEffect(() => {
    if (open && scrollEl && shouldVirtualize) {
      rowVirtualizer.measure();
    }
  }, [open, scrollEl, shouldVirtualize, flatRows.length, rowVirtualizer]);

  React.useEffect(() => {
    if (scrollEl) {
      scrollEl.scrollTop = 0;
    }
  }, [scrollEl, activeCategoryChip, debouncedQuery]);

  const virtualItems = shouldVirtualize ? rowVirtualizer.getVirtualItems() : [];
  const useVirtualizedDom = shouldVirtualize && virtualItems.length > 0;

  const renderRowNode = (row: FlatRow<TMeta>) => {
    if (row.type === "header") {
      return (
        <div className="px-3 pt-2 pb-1 text-[11px] font-bold tracking-wider uppercase text-ink-muted">
          {row.headerLabel}
        </div>
      );
    }

    if (row.type === "none") {
      const isSelected = value === null || value === "";
      return (
        <Command.Item
          value={`__none__ ${noneLabel}`}
          onSelect={() => handleSelectValue(null)}
          className={cn(
            "flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-2 rounded-[16px] px-3 py-2 text-sm font-semibold text-ink transition-colors data-[selected=true]:bg-blue-soft",
            isSelected && "bg-blue/65"
          )}
        >
          <span>{noneLabel}</span>
          {isSelected && <Check className="h-4 w-4 shrink-0 text-ink" strokeWidth={1.8} />}
        </Command.Item>
      );
    }

    const item = row.item;
    if (!item) return null;
    const isSelected = value === item.value;
    const highlighted = <HighlightedText text={item.label} query={debouncedQuery} />;

    return (
      <Command.Item
        value={`${item.value} ${item.label} ${item.secondaryLabel ?? ""} ${(item.aliases ?? []).join(" ")}`}
        onSelect={() => handleSelectValue(item)}
        className={cn(
          "flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-2 rounded-[16px] px-3 py-2 text-sm text-ink transition-colors data-[selected=true]:bg-blue-soft",
          isSelected && "bg-blue/60 font-semibold"
        )}
      >
        <div className="min-w-0 flex-1">
          {renderItem ? (
            renderItem(item, {
              selected: isSelected,
              highlightedLabel: highlighted,
              query: debouncedQuery,
            })
          ) : (
            <div className="flex flex-col">
              <span className="truncate font-semibold">{highlighted}</span>
              {item.secondaryLabel && (
                <span className="truncate text-xs text-ink-muted">
                  <HighlightedText text={item.secondaryLabel} query={debouncedQuery} />
                </span>
              )}
            </div>
          )}
        </div>
        {isSelected && <Check className="h-4 w-4 shrink-0 text-ink" strokeWidth={1.8} />}
      </Command.Item>
    );
  };

  const commandBody = (
    <Command shouldFilter={false} className="flex h-full min-h-0 flex-col">
      {/* Sticky Search Header */}
      <div className="shrink-0 border-b border-ink/12 p-3">
        <div className="flex items-center gap-2 rounded-full border border-ink/15 bg-white px-3.5 py-2">
          <Search className="h-4 w-4 shrink-0 text-ink-muted" strokeWidth={1.5} />
          <Command.Input
            autoFocus
            value={rawQuery}
            onValueChange={setRawQuery}
            placeholder={searchPlaceholder}
            className="min-h-[28px] w-full bg-transparent text-base text-ink placeholder:text-ink-muted focus:outline-none"
          />
          {rawQuery && (
            <button
              type="button"
              aria-label={clearAriaLabel}
              onClick={() => setRawQuery("")}
              className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink-muted hover:bg-blue-soft/70 hover:text-ink"
            >
              <X className="h-3.5 w-3.5" strokeWidth={1.8} />
            </button>
          )}
        </div>

        {categoryChips && categoryChips.length > 0 && (
          <div className="mt-2 flex max-h-[120px] flex-wrap gap-1.5 overflow-y-auto">
            {categoryChips.map((chip) => {
              const active = activeCategoryChip === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setActiveCategoryChip(chip.id)}
                  className={cn(
                    "min-h-[30px] cursor-pointer rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink",
                    active
                      ? "border-ink/25 bg-blue text-ink"
                      : "border-ink/12 bg-white text-ink-muted hover:bg-blue-soft/60 hover:text-ink"
                  )}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Scrollable / Virtualized Results */}
      <Command.List
        ref={setScrollEl}
        className={cn(
          "min-h-[180px] flex-1 overflow-y-auto overscroll-contain p-2",
          !isMobile && "max-h-[min(45vh,300px)]"
        )}
      >
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-sm text-ink-muted">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>{searchPlaceholder}</span>
          </div>
        ) : flatRows.length === 0 ? (
          <div className="py-8 text-center text-sm font-medium text-ink-muted">
            {emptyText}
          </div>
        ) : useVirtualizedDom ? (
          <div
            style={{
              height: `${rowVirtualizer.getTotalSize()}px`,
              width: "100%",
              position: "relative",
            }}
          >
            {virtualItems.map((virtualRow) => {
              const row = flatRows[virtualRow.index];
              if (!row) return null;
              return (
                <div
                  key={row.key}
                  data-index={virtualRow.index}
                  ref={rowVirtualizer.measureElement}
                  style={{
                    position: "absolute",
                    top: 0,
                    left: 0,
                    width: "100%",
                    transform: `translateY(${virtualRow.start}px)`,
                  }}
                >
                  {renderRowNode(row)}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex flex-col gap-0.5">
            {flatRows.map((row) => (
              <React.Fragment key={row.key}>{renderRowNode(row)}</React.Fragment>
            ))}
          </div>
        )}
      </Command.List>
    </Command>
  );

  const triggerNode = (
    <div className={cn("relative flex items-center", className)}>
      <button
        type="button"
        role="combobox"
        data-testid={testId}
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-controls={open ? "search-combobox-listbox" : undefined}
        onClick={() => handleOpenChange(!open)}
        className={cn(
          "inline-flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-2 rounded-full border border-ink/15 bg-white/85 px-4 py-2 text-left text-base text-ink transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-ivory",
          allowNone && value ? "pr-11" : ""
        )}
      >
        <span className="min-w-0 flex-1 truncate">
          {selectedItem ? selectedItem.label : value ? value : allowNone ? noneLabel : placeholder}
        </span>
        <ChevronDown className="h-4 w-4 shrink-0 text-ink-muted" strokeWidth={1.5} />
      </button>

      {allowNone && value && (
        <button
          type="button"
          aria-label={clearAriaLabel}
          onClick={(e) => {
            e.stopPropagation();
            onChange(null, null);
          }}
          className="absolute right-8 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-ink-muted hover:bg-blue-soft/80 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
        >
          <X className="h-3.5 w-3.5" strokeWidth={1.8} />
        </button>
      )}
    </div>
  );

  if (isMobile) {
    return (
      <>
        {triggerNode}
        <Dialog.Root open={open} onOpenChange={handleOpenChange}>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-[55] bg-ink/25 backdrop-blur-xs" />
            <Dialog.Content
              id="search-combobox-listbox"
              aria-label={ariaLabel ?? placeholder}
              className="glass-popover fixed inset-x-0 bottom-0 z-[var(--z-popover)] flex h-[88dvh] flex-col overflow-hidden rounded-t-[24px] text-ink focus:outline-none"
            >
              <div className="flex items-center justify-between border-b border-ink/12 px-4 pt-3 pb-2">
                <Dialog.Title className="font-display text-base font-extrabold text-ink">
                  {ariaLabel ?? placeholder}
                </Dialog.Title>
                <Dialog.Close asChild>
                  <button
                    type="button"
                    aria-label={clearAriaLabel}
                    className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-ink/12 bg-white text-ink"
                  >
                    <X className="h-4 w-4" strokeWidth={1.5} />
                  </button>
                </Dialog.Close>
              </div>
              <div className="min-h-0 flex-1">{commandBody}</div>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      </>
    );
  }

  return (
    <Popover.Root open={open} onOpenChange={handleOpenChange}>
      <Popover.Anchor asChild>{triggerNode}</Popover.Anchor>
      <Popover.Portal>
        <Popover.Content
          id="search-combobox-listbox"
          sideOffset={6}
          collisionPadding={12}
          align="start"
          className="glass-popover z-[var(--z-popover)] flex max-h-[min(75vh,500px)] w-[max(var(--radix-popover-trigger-width),360px)] max-w-[min(92vw,460px)] flex-col overflow-hidden rounded-[24px] text-ink focus:outline-none"
        >
          {commandBody}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
