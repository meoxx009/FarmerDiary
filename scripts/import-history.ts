/**
 * Official CSV history importer:
 * Reads a downloaded Agmarknet / eNAM CSV file and merges rows into AGMARKNET_HISTORY_PATH
 * preserving gaps (missing dates are never interpolated).
 *
 * Usage:
 *   node scripts/import-history.ts <path-to-official.csv>
 */

import { readFile } from "node:fs/promises";
import path from "node:path";
import {
  appendHistoryRecords,
  parseOfficialHistoryCsv,
} from "../src/lib/data/server/history-store.ts";

async function main() {
  const fileArg = process.argv[2];
  if (!fileArg) {
    console.error("Usage: node scripts/import-history.ts <path-to-csv>");
    process.exitCode = 1;
    return;
  }

  const resolved = path.resolve(process.cwd(), fileArg);
  const csvText = await readFile(resolved, "utf-8");
  const records = parseOfficialHistoryCsv(csvText);

  if (records.length === 0) {
    console.warn("[import-history] No valid rows parsed from CSV:", resolved);
    return;
  }

  const saved = await appendHistoryRecords(records);
  console.log(
    `[import-history] Imported ${saved.addedOrUpdated} record(s) from ${path.basename(
      resolved
    )}. Store total=${saved.totalStored}`
  );
}

main().catch((err) => {
  console.error("[import-history] Failed:", err);
  process.exitCode = 1;
});
