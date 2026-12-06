import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { backtest } from "@/lib/engine";
import { fetchAgmarknetLive, normalizeDataGovRow } from "../server/agmarknet";
import {
  appendHistoryRecords,
  getStoredPriceHistory,
  parseOfficialHistoryCsv,
} from "../server/history-store";
import { loadWarehousesServer } from "../server/wdra-loader";

describe("live data adapters & history store", () => {
  let tmpDir = "";
  const origEnv = { ...process.env };

  beforeEach(async () => {
    tmpDir = await mkdtemp(path.join(os.tmpdir(), "fd-live-"));
    process.env.AGMARKNET_CACHE_PATH = path.join(tmpDir, "cache.json");
    process.env.AGMARKNET_HISTORY_PATH = path.join(tmpDir, "history.json");
    process.env.WDRA_CSV_PATH = path.join(tmpDir, "missing-wdra.csv");
  });

  afterEach(async () => {
    process.env = { ...origEnv };
    if (tmpDir) {
      await rm(tmpDir, { recursive: true, force: true });
    }
  });

  it("normalizes data.gov.in row and flags unconfirmed units honestly", () => {
    const row = {
      state: "Madhya Pradesh",
      district: "Bhopal",
      market: "Bhopal",
      commodity: "Wheat",
      variety: "Lokwan",
      grade: "FAQ",
      arrival_date: "05/12/2026",
      min_price: "2400",
      max_price: "2580",
      modal_price: "2490",
    };

    const unconfirmed = normalizeDataGovRow(
      row,
      {
        state: "state",
        district: "district",
        market: "market",
        commodity: "commodity",
        variety: "variety",
        grade: "grade",
        arrival_date: "arrival_date",
        min_price: "min_price",
        max_price: "max_price",
        modal_price: "modal_price",
      },
      "2026-12-05T09:00:00Z",
      false
    );
    expect(unconfirmed?.modal).toBe(2490);
    expect(unconfirmed?.date).toBe("2026-12-05");
    expect(unconfirmed?.demo).toBe(false);
    expect(unconfirmed?.source).toContain("unit unconfirmed");
  });

  it("caches daily Agmarknet responses and serves cached tagged data on API failure", async () => {
    process.env.DATA_GOV_IN_API_KEY = "test-secret-key";
    process.env.DATA_GOV_RESOURCE_ID = "test-resource-id";
    process.env.DATA_GOV_UNITS_CONFIRMED = "true";

    const okFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          records: [
            {
              market: "Bhopal",
              commodity: "Wheat",
              variety: "Lokwan",
              arrival_date: "2026-12-05",
              min_price: 2450,
              max_price: 2600,
              modal_price: 2525,
            },
          ],
        }),
        { status: 200 }
      );

    const liveRes = await fetchAgmarknetLive({
      commodity: "wheat",
      fetchImpl: okFetch,
      forceRefresh: true,
    });
    expect(liveRes.ok).toBe(true);
    expect(liveRes.cached).toBe(false);
    expect(liveRes.records[0]?.modal).toBe(2525);
    expect(liveRes.records[0]?.demo).toBe(false);

    // Simulate upstream failure with forceRefresh=true -> returns cached tagged "cached"
    const failingFetch: typeof fetch = async () =>
      new Response("upstream error", { status: 503 });

    const fallbackRes = await fetchAgmarknetLive({
      commodity: "wheat",
      fetchImpl: failingFetch,
      forceRefresh: true,
    });
    expect(fallbackRes.ok).toBe(true);
    expect(fallbackRes.cached).toBe(true);
    expect(fallbackRes.status).toBe("cached");
    expect(fallbackRes.records[0]?.cached).toBe(true);
    expect(fallbackRes.records[0]?.source).toContain("cached");
  });

  it("imports CSV history keeping gaps uninterpolated, reports days available, and gates backtest", async () => {
    const csvHeader =
      "commodity,market,variety,arrival_date,min_price,max_price,modal_price\n";
    const shortCsv =
      csvHeader +
      [
        "Wheat,Bhopal,Lokwan,2026-12-01,2400,2520,2460",
        "Wheat,Bhopal,Lokwan,2026-12-03,2410,2530,2475",
        "Wheat,Bhopal,Lokwan,2026-12-05,2430,2550,2490",
      ].join("\n");

    const parsedShort = parseOfficialHistoryCsv(shortCsv, "Agmarknet Portal", true);
    await appendHistoryRecords(parsedShort);
    const shortSeries = await getStoredPriceHistory("wheat", "bhopal", 1);

    expect(shortSeries?.demo).toBe(false);
    expect(shortSeries?.availableDays).toBe(3);
    expect(shortSeries?.source).toContain("History: 3 days available");
    expect(shortSeries?.points.some((p) => p.modal === null)).toBe(true);
    expect(backtest(shortSeries!, 7).statusLabel).toBe(
      "Past accuracy: not yet measured"
    );

    // Build 55 days of real daily rows to enable rolling backtest MAPE measurement
    const rows: string[] = [];
    const base = new Date("2026-10-01T00:00:00Z");
    for (let i = 0; i < 55; i += 1) {
      const dt = new Date(base);
      dt.setUTCDate(base.getUTCDate() + i);
      const iso = dt.toISOString().slice(0, 10);
      const modal = 2400 + (i % 7) * 15;
      rows.push(`Wheat,Bhopal,Lokwan,${iso},${modal - 40},${modal + 40},${modal}`);
    }
    const longParsed = parseOfficialHistoryCsv(
      csvHeader + rows.join("\n"),
      "Agmarknet Portal",
      true
    );
    await appendHistoryRecords(longParsed);
    const longSeries = await getStoredPriceHistory("wheat", "bhopal", 3);
    const bt = backtest(longSeries!, 7);
    expect(bt.mape).not.toBeNull();
    expect(bt.evaluatedOrigins).toBeGreaterThan(0);
  });

  it("loads WDRA CSV when present (demo:false) and returns empty when absent (no fake rows)", async () => {
    const absent = await loadWarehousesServer({});
    expect(absent.sourceMode).toBe("empty");
    expect(absent.items).toHaveLength(0);

    const csvPath = path.join(tmpDir, "wdra.csv");
    await writeFile(
      csvPath,
      [
        "name,district,state,type,capacity,price_per_ton,wdra_registered",
        "Official Central Godown,bhopal,mp,dry,5000,145,true",
      ].join("\n"),
      "utf-8"
    );
    const loaded = await loadWarehousesServer({}, csvPath);
    expect(loaded.sourceMode).toBe("live_csv");
    expect(loaded.items).toHaveLength(1);
    expect(loaded.items[0]?.demo).toBe(false);
    expect(loaded.items[0]?.wdraRegistered).toBe(true);
  });
});
