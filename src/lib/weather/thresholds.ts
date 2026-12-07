/**
 * Thresholds for deterministic farm weather advisories.
 * General agromet rules of thumb; confirm thresholds with local KVK / IMD Agromet advisories.
 */
export const WEATHER_ADVICE_THRESHOLDS = {
  /** Ruleset version stamped into advice card footers. */
  rulesVersion: "v1" as const,

  spray: {
    /** Max sustained wind speed (km/h) acceptable inside a 3h spray window (avoid drift). */
    maxWindowWindKmh: 12,
    /** Max hourly rain probability (%) acceptable inside a spray window. */
    maxWindowRainProbPct: 20,
    /** Max temperature (°C) acceptable for foliar spray (reduce evaporation / leaf scorch). */
    maxWindowTempC: 32,
    /** Hours after a spray window that must stay rain-free (wash-off safety margin). */
    dryHoursAfterWindow: 6,
    /** 24h rain probability (%) above which spraying is marked AVOID. */
    avoidNext24hRainProbPct: 40,
    /** 24h precipitation (mm) at or above which spraying is marked AVOID. */
    avoidNext24hRainMm: 2,
    /** Wind gusts (km/h) at or above which spraying is marked AVOID. */
    avoidGustsKmh: 25,
    /** Length of target continuous spray window in hours. */
    windowDurationHours: 3,
    /** Lookahead horizon (hours) when searching for best 3h spray window. */
    lookaheadHours: 48,
    /** Early morning spray hours (IST 24h). */
    morningHours: [5, 6, 7, 8, 9] as ReadonlyArray<number>,
    /** Late afternoon / evening spray hours (IST 24h). */
    eveningHours: [16, 17, 18, 19] as ReadonlyArray<number>,
  },

  fertilizer: {
    /** Next-48h rain (mm) at or above which top-dressing faces high runoff/leaching risk. */
    avoidNext48hRainMm: 10,
    /** Midday air temperature (°C) at or above which urea/top-dressing volatilization rises sharply. */
    avoidMaxTempC: 35,
    /** Upper bound of beneficial light rain (mm) for top-dressing incorporation. */
    lightRainMaxMm: 10,
    /** Lower bound of light rain (mm) noted as helpful moisture. */
    lightRainMinMm: 2,
    /** Topsoil moisture (m3/m3) above which surface is treated as waterlogged (if field available). */
    waterloggedSoilMoisture: 0.36,
    /** Prior/same-day heavy rain (mm) treated as likely wet field when soil moisture unavailable. */
    wetFieldRainMm: 15,
  },

  irrigation: {
    /** Next-48h rainfall (mm) at or above which planned irrigation can usually wait. */
    skipRainNext48hMm: 5,
    /** 3-day cumulative FAO-56 ET0 (mm) considered high evaporative demand when dry. */
    high3DayEt0Mm: 14,
    /** Topsoil moisture (m3/m3) below which soil check / irrigation is likely needed. */
    drySoilMoisture: 0.16,
    /** Fallback daytime temperature (°C) indicating warm evaporative demand if ET0 is absent. */
    warmFallbackTempC: 32,
  },

  sowing: {
    /** Single-day rain (mm) over next 3 days considered too heavy/waterlogging risk for sowing. */
    heavyRainMm: 15,
    /** Minimum night temperature (°C) threshold flagging cold/frost risk for germination. */
    frostRiskTempC: 4,
    /** Maximum daytime temperature (°C) flagging extreme heat risk for seedlings. */
    heatRiskTempC: 38,
    /** Ideal dry-to-moist single-day ceiling for field preparation and sowing. */
    maxWorkableDailyRainMm: 8,
  },

  fieldWork: {
    /** Daily rain (mm) at or above which soil is sticky / unworkable for weeding or hoeing. */
    wetRainMm: 2,
    /** Daily rain probability (%) above which field work is marked WAIT. */
    wetRainProbPct: 50,
    /** Gusts (km/h) making outdoor field work unsafe. */
    unsafeGustsKmh: 40,
  },

  harvest: {
    /** Number of consecutive dry days needed for safe harvest & sun-drying. */
    consecutiveDryDays: 2,
    /** Max rain probability (%) per day allowed inside a harvest & drying window. */
    maxDryDayRainProbPct: 20,
    /** Max rainfall (mm) per day allowed inside a harvest & drying window. */
    maxDryDayRainMm: 0.5,
  },

  frost: {
    /** Minimum night temp (°C) at or below which critical cold/frost warning triggers. */
    warningTempC: 2,
    /** Minimum night temp (°C) at or below which frost WATCH triggers. */
    watchTempC: 4,
    /** Calm wind (km/h) threshold increasing radiative frost risk on clear nights. */
    calmWindKmh: 10,
  },

  heat: {
    /** Maximum temp (°C) at or above which severe heat warning triggers. */
    warningTempC: 42,
    /** Maximum temp (°C) at or above which heat stress WATCH triggers. */
    watchTempC: 38,
  },

  wind: {
    /** Wind gusts (km/h) at or above which high-wind/storm warning triggers. */
    stormGustsKmh: 40,
    /** Wind gusts (km/h) triggering moderate wind WATCH. */
    watchGustsKmh: 25,
    /** WMO weather codes representing thunderstorm / hail conditions. */
    thunderCodes: [95, 96, 97, 98, 99] as ReadonlyArray<number>,
  },

  disease: {
    /** Relative humidity (%) threshold for prolonged canopy wetness. */
    highHumidityPct: 85,
    /** Consecutive hours at >= highHumidityPct within ideal pathogen temp band. */
    minConsecutiveHours: 8,
    /** Minimum air temp (°C) for fungal disease favorability band. */
    minTempC: 10,
    /** Maximum air temp (°C) for fungal disease favorability band. */
    maxTempC: 30,
    /** WMO weather codes for fog / depositing rime fog. */
    fogCodes: [45, 48] as ReadonlyArray<number>,
  },

  storage: {
    /** Rain probability (%) on near-term travel days warranting covered bags / delay. */
    rainRiskProbPct: 40,
    /** Daily rainfall (mm) on near-term travel days warranting cover / reschedule. */
    rainRiskMm: 2,
    /** Peak ambient humidity (%) raising storage moisture watch. */
    highHumidityPct: 80,
  },
} as const;
