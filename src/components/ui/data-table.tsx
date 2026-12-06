import * as React from "react";
import { cn } from "@/lib/utils";
import { Glass } from "./glass";

export interface TableColumn<T> {
  key: string;
  header: string;
  align?: "left" | "right";
  render: (row: T) => React.ReactNode;
}

export interface DataTableProps<T> {
  columns: ReadonlyArray<TableColumn<T>>;
  rows: ReadonlyArray<T>;
  getRowKey: (row: T, index: number) => string;
  emptyText?: string;
  className?: string;
}

export function DataTable<T>({
  columns,
  rows,
  getRowKey,
  emptyText = "Abhi data nahi mila",
  className,
}: DataTableProps<T>) {
  return (
    <Glass variant="frost" className={cn("overflow-hidden p-0", className)}>
      <div className="w-full overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-ink/12 bg-white/55">
              {columns.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  className={cn(
                    "px-4 py-3 text-[11px] font-semibold tracking-[0.08em] uppercase text-ink-muted whitespace-nowrap",
                    col.align === "right" && "text-right"
                  )}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length}
                  className="px-4 py-6 text-center text-base text-ink-muted"
                >
                  {emptyText}
                </td>
              </tr>
            ) : (
              rows.map((row, idx) => (
                <tr
                  key={getRowKey(row, idx)}
                  className="border-b border-ink/12 last:border-b-0 even:bg-blue-soft/45"
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={cn(
                        "min-h-[48px] px-4 py-3 text-base text-ink whitespace-nowrap",
                        col.align === "right" && "text-right tabular-nums"
                      )}
                    >
                      {col.render(row)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </Glass>
  );
}
