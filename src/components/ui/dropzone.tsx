"use client";

import * as React from "react";
import { Trash2, UploadCloud } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "./button";

export interface FileDropzoneProps {
  accept?: string;
  selectedFileName?: string | null;
  onFileSelect: (file: File | null) => void;
  onClear?: () => void;
  title: string;
  hint: string;
  browseLabel: string;
  clearLabel?: string;
  className?: string;
}

export function FileDropzone({
  accept = "image/*",
  selectedFileName,
  onFileSelect,
  onClear,
  title,
  hint,
  browseLabel,
  clearLabel = "Delete",
  className,
}: FileDropzoneProps) {
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = React.useState(false);

  const handleFiles = (files: FileList | null) => {
    const file = files?.item(0);
    if (file) {
      onFileSelect(file);
    }
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        handleFiles(e.dataTransfer.files);
      }}
      className={cn(
        "glass-clear flex min-h-[140px] flex-col items-center justify-center gap-3 rounded-[24px] border border-dashed border-ink/25 p-5 text-center transition-colors",
        dragging && "bg-blue-soft/65 border-ink/45",
        className
      )}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="sr-only"
        onChange={(e) => handleFiles(e.target.files)}
      />

      <span className="flex h-11 w-11 items-center justify-center rounded-full border border-ink/12 bg-blue-soft">
        <UploadCloud className="h-5 w-5 text-ink" strokeWidth={1.5} />
      </span>

      <div className="flex flex-col gap-1">
        <p className="text-base font-semibold text-ink">{title}</p>
        <p className="text-sm text-ink-muted">
          {selectedFileName ? selectedFileName : hint}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2">
        <Button
          variant="secondary"
          size="sm"
          showDot={false}
          onClick={() => inputRef.current?.click()}
        >
          {browseLabel}
        </Button>

        {selectedFileName && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              if (inputRef.current) inputRef.current.value = "";
              onFileSelect(null);
              onClear?.();
            }}
          >
            <Trash2 className="h-4 w-4 text-warn" strokeWidth={1.5} />
            <span className="ml-1.5 text-ink">{clearLabel}</span>
          </Button>
        )}
      </div>
    </div>
  );
}
