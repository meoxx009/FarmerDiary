/**
 * Scheduled daily snapshot script:
 * Fetches current daily mandi rates via Agmarknet / data.gov.in adapter
 * and appends normalized records into AGMARKNET_HISTORY_PATH so 6-month history builds daily.
 *
 * Usage:
 *   node scripts/snapshot.ts
 */

import { fetchAgmarknetLive } from "../src/lib/data/server/agmarknet.ts";
import { appendHistoryRecords } from "../src/lib/data/server/history-store.ts";

const TARGET_COMMODITIES = ["wheat", "soybean", "onion", "tomato", "potato"];

async function main() {
  console.log("[snapshot] Starting daily Agmarknet snapshot...");
  let totalAdded = 0;

  for (const commodity of TARGET_COMMODITIES) {
    const res = await fetchAgmarknetLive({ commodity, forceRefresh: true });
    if (!res.ok) {
      console.warn(
        `[snapshot] Skipped ${commodity}: status=${res.status} (${res.error ?? "no data"})`
      );
      continue;
    }
    if (res.records.length > 0) {
      const saved = await appendHistoryRecords(res.records);
      totalAdded += saved.addedOrUpdated;
      console.log(
        `[snapshot] ${commodity}: recorded ${saved.addedOrUpdated} row(s), store total=${saved.totalStored}`
      );
    }
  }

  console.log(`[snapshot] Completed. Total rows recorded: ${totalAdded}`);
}

main().catch((err) => {
  console.error("[snapshot] Fatal error:", err);
  process.exitCode = 1;
});
