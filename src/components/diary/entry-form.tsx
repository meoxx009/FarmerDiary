"use client";

import * as React from "react";
import { AlertCircle } from "lucide-react";
import { useToday } from "@/hooks/use-today";
import type { TranslationDictionary } from "@/i18n/types";
import { DIARY_CATEGORIES, normalizeDiaryCategory } from "@/lib/engine";
import type { DiaryCategory, Expense } from "@/lib/types";
import { Button, Glass, Input, Label, SelectField } from "@/components/ui";

export interface EntryFormProps {
  t: TranslationDictionary;
  seasonId: string;
  cropId: string;
  editingEntry: Expense | null;
  onSave: (entry: Expense, isEdit: boolean) => Promise<void> | void;
  onCancelEdit: () => void;
}

export function EntryForm({
  t,
  seasonId,
  cropId,
  editingEntry,
  onSave,
  onCancelEdit,
}: EntryFormProps) {
  const d = t.diaryPage;
  const { today } = useToday();
  const isEditing = Boolean(editingEntry);

  const [category, setCategory] = React.useState<DiaryCategory>(
    editingEntry ? normalizeDiaryCategory(editingEntry.category) : "cultivation"
  );
  const [amount, setAmount] = React.useState(
    editingEntry ? String(editingEntry.amount) : ""
  );
  const [date, setDate] = React.useState(editingEntry?.date ?? today);
  const [note, setNote] = React.useState(editingEntry?.note ?? "");
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  const categoryOptions = React.useMemo(
    () =>
      DIARY_CATEGORIES.map((cat) => ({
        value: cat,
        label: d.categories[cat],
      })),
    [d.categories]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      setErrorMsg(d.entryAmountError);
      return;
    }
    if (!date.trim()) {
      setErrorMsg(d.entryDateError);
      return;
    }

    setErrorMsg(null);
    const record: Expense = {
      id: editingEntry?.id ?? `exp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      seasonId,
      crop: cropId,
      category,
      amount: Math.round(numAmount * 100) / 100,
      date: date.trim(),
      note: note.trim() ? note.trim() : undefined,
    };

    setSaving(true);
    try {
      await onSave(record, isEditing);
      if (!isEditing) {
        setAmount("");
        setNote("");
        setDate(today);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Glass variant="frost" className="p-5 sm:p-6">
      <h2 className="font-display text-lg font-bold text-ink">
        {isEditing ? d.entryEditTitle : d.entryFormTitle}
      </h2>

      {errorMsg && (
        <div
          role="alert"
          className="mt-3 flex items-center gap-2 rounded-2xl border border-warn/40 bg-white/80 px-3.5 py-2.5 text-sm font-medium text-warn"
        >
          <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.5} />
          <span>{errorMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-3.5">
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label>{d.categoryLabel}</Label>
            <SelectField
              ariaLabel={d.categoryLabel}
              value={category}
              onValueChange={(v) => setCategory(v as DiaryCategory)}
              options={categoryOptions}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="diary-entry-amount">{d.amountLabel}</Label>
            <Input
              id="diary-entry-amount"
              type="number"
              min="1"
              step="1"
              placeholder="e.g. 1500"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="diary-entry-date">{d.dateLabel}</Label>
            <Input
              id="diary-entry-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="diary-entry-note">{d.noteLabel}</Label>
            <Input
              id="diary-entry-note"
              type="text"
              placeholder={d.notePlaceholder}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Button type="submit" variant="primary" loading={saving}>
            {isEditing ? d.updateEntryBtn : d.addEntryBtn}
          </Button>
          {isEditing && (
            <Button type="button" variant="secondary" onClick={onCancelEdit}>
              {d.cancelBtn}
            </Button>
          )}
        </div>
      </form>
    </Glass>
  );
}
