/**
 * Builds the combined crop catalogue (curated + distinct live Agmarknet commodity names)
 * and writes `data/crop-catalogue.json` for daily caching.
 *
 * Usage:
 *   node scripts/build-crop-catalogue.ts
 */

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { getCropCatalogue } from "../src/lib/data/crops.ts";
import { fetchAgmarknetLive, getCacheFilePath } from "../src/lib/data/server/agmarknet.ts";

async function main() {
  console.log("[build-crop-catalogue] Gathering distinct Agmarknet commodities...");
  const liveCommodities = new Set<string>();

  const liveRes = await fetchAgmarknetLive({ limit: 500 });
  for (const row of liveRes.records) {
    if (row.crop) liveCommodities.add(row.crop);
  }

  try {
    const rawCache = await readFile(getCacheFilePath(), "utf-8");
    const parsed = JSON.parse(rawCache) as { records?: Array<{ crop?: string }> };
    for (const row of parsed.records ?? []) {
      if (row.crop) liveCommodities.add(row.crop);
    }
  } catch {
    // No disk cache yet; curated catalogue alone is used cleanly.
  }

  const catalogue = getCropCatalogue({
    mode: "live",
    liveCommodities: Array.from(liveCommodities),
  });

  const outPath = path.resolve(process.cwd(), "data", "crop-catalogue.json");
  await mkdir(path.dirname(outPath), { recursive: true });
  await writeFile(
    outPath,
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        totalCount: catalogue.length,
        items: catalogue,
      },
      null,
      2
    ),
    "utf-8"
  );

  console.log(
    `[build-crop-catalogue] Wrote ${catalogue.length} crops (${liveCommodities.size} live commodities merged) to ${outPath}`
  );
}

main().catch((err) => {
  console.error("[build-crop-catalogue] Error:", err);
  process.exit(1);
});
