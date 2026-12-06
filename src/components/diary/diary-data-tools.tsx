"use client";

import * as React from "react";
import { AlertTriangle, Download, Trash2, Upload } from "lucide-react";
import type { TranslationDictionary } from "@/i18n/types";
import { Button, Glass } from "@/components/ui";

export interface DiaryDataToolsProps {
  t: TranslationDictionary;
  onExportJson: () => void;
  onImportFile: (file: File) => void;
  onDeleteAll: () => Promise<void> | void;
}

export function DiaryDataTools({
  t,
  onExportJson,
  onImportFile,
  onDeleteAll,
}: DiaryDataToolsProps) {
  const d = t.diaryPage;
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onImportFile(file);
    }
    e.target.value = "";
  };

  const handleConfirmDelete = async () => {
    setDeleting(true);
    try {
      await onDeleteAll();
      setConfirmOpen(false);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Glass variant="clear" className="p-5 sm:p-6">
      <h2 className="font-display text-base font-bold text-ink">
        {d.dataToolsTitle}
      </h2>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button type="button" variant="secondary" onClick={onExportJson}>
          <Download className="h-4 w-4" strokeWidth={1.5} />
          <span>{d.exportJsonBtn}</span>
        </Button>

        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          onChange={handleFileChange}
          className="sr-only"
          aria-label={d.importJsonBtn}
        />
        <Button
          type="button"
          variant="secondary"
          onClick={() => fileInputRef.current?.click()}
        >
          <Upload className="h-4 w-4" strokeWidth={1.5} />
          <span>{d.importJsonBtn}</span>
        </Button>

        <Button
          type="button"
          variant="secondary"
          onClick={() => setConfirmOpen(true)}
          className="border-warn/40 text-warn hover:bg-white"
        >
          <Trash2 className="h-4 w-4" strokeWidth={1.5} />
          <span>{d.deleteAllBtn}</span>
        </Button>
      </div>

      {confirmOpen && (
        <div
          role="alertdialog"
          aria-labelledby="diary-delete-all-title"
          aria-describedby="diary-delete-all-desc"
          className="mt-4 rounded-2xl border border-warn/40 bg-white/90 p-4"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle
              className="mt-0.5 h-5 w-5 shrink-0 text-warn"
              strokeWidth={1.5}
            />
            <div className="flex-1">
              <h3
                id="diary-delete-all-title"
                className="font-display text-base font-bold text-ink"
              >
                {d.deleteAllConfirmTitle}
              </h3>
              <p
                id="diary-delete-all-desc"
                className="mt-1 text-sm text-ink-muted"
              >
                {d.deleteAllConfirmDesc}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2.5">
                <Button
                  type="button"
                  variant="secondary"
                  loading={deleting}
                  onClick={handleConfirmDelete}
                  className="border-warn bg-white font-bold text-warn"
                >
                  {d.deleteAllConfirmBtn}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setConfirmOpen(false)}
                >
                  {d.cancelBtn}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </Glass>
  );
}
