import { NextResponse } from "next/server";
import { getDataMode, getMspForCrop } from "@/lib/data";
import { inspectAgmarknetHealth } from "@/lib/data/server/agmarknet";
import { inspectHistoryHealth } from "@/lib/data/server/history-store";
import { loadWarehousesServer } from "@/lib/data/server/wdra-loader";

export async function GET() {
  const [agmarknet, history, warehouses] = await Promise.all([
    inspectAgmarknetHealth(),
    inspectHistoryHealth(),
    loadWarehousesServer({}),
  ]);

  const wheatMsp = getMspForCrop("wheat");
  const hasGeminiKey = Boolean(process.env.GEMINI_API_KEY?.trim());
  const geminiModel = process.env.GEMINI_MODEL?.trim() || null;
  const geminiFallbackModel = process.env.GEMINI_FALLBACK_MODEL?.trim() || null;
  const isGeminiReady = hasGeminiKey && Boolean(geminiModel);

  return NextResponse.json({
    ok: true,
    checkedAt: new Date().toISOString(),
    dataMode: getDataMode(),
    sources: {
      agmarknet: {
        status: agmarknet.configured
          ? agmarknet.cachedCount > 0
            ? "ok"
            : "configured_awaiting_fetch"
          : agmarknet.cachedCount > 0
            ? "cached_only"
            : "unconfigured",
        lastFetchedAt: agmarknet.lastFetchedAt,
        cachedRecords: agmarknet.cachedCount,
        historyDaysAvailable: history.distinctDays,
        historyLastUpdatedAt: history.updatedAt,
      },
      openMeteo: {
        status: "live_no_key_required",
        endpoint: "/api/weather",
      },
      wdraWarehouses: {
        status: warehouses.sourceMode,
        count: warehouses.items.length,
        lastFetchedAt: warehouses.lastLoadedAt,
      },
      msp: {
        status: wheatMsp?.pricePerQuintal ? "static_cacp_loaded" : "missing",
        source: wheatMsp?.source ?? "CACP / PIB",
      },
      visionDisease: {
        status: isGeminiReady
          ? "configured"
          : hasGeminiKey
            ? "missing_model"
            : "demo_fallback",
        model: geminiModel,
        fallbackModel: geminiFallbackModel,
      },
      chatAssistant: {
        status: isGeminiReady
          ? "configured"
          : hasGeminiKey
            ? "missing_model"
            : "basic_mode",
        model: geminiModel,
        fallbackModel: geminiFallbackModel,
      },
    },
  });
}
