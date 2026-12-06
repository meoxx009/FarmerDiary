import type {
  ConfidenceLevel,
  Forecast,
  ForecastDay,
  PriceSeries,
  PriceSeriesPoint,
} from "@/lib/types";

interface ValidPoint {
  date: string;
  modal: number;
  dayIndex: number;
}

export interface BacktestResult {
  mape: number | null;
  evaluatedOrigins: number;
  statusLabel: string;
}

function parseIsoDayNumber(isoDate: string): number {
  return Math.floor(Date.parse(`${isoDate}T00:00:00Z`) / 86_400_000);
}

function addDaysIso(isoDate: string, deltaDays: number): string {
  const dt = new Date(`${isoDate}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

function extractValidPoints(points: ReadonlyArray<PriceSeriesPoint>): ValidPoint[] {
  const valid: ValidPoint[] = [];
  for (const pt of points) {
    if (pt.modal !== null && Number.isFinite(pt.modal)) {
      valid.push({
        date: pt.date,
        modal: pt.modal,
        dayIndex: parseIsoDayNumber(pt.date),
      });
    }
  }
  return valid;
}

function computeOlsSlope(points: ReadonlyArray<ValidPoint>): number {
  const n = points.length;
  if (n < 2) return 0;

  const baseDay = points[0]?.dayIndex ?? 0;
  let sumX = 0;
  let sumY = 0;
  for (const p of points) {
    const x = p.dayIndex - baseDay;
    sumX += x;
    sumY += p.modal;
  }
  const meanX = sumX / n;
  const meanY = sumY / n;

  let num = 0;
  let den = 0;
  for (const p of points) {
    const x = p.dayIndex - baseDay;
    const dx = x - meanX;
    num += dx * (p.modal - meanY);
    den += dx * dx;
  }

  return den > 0 ? num / den : 0;
}

function findNearestByDay(
  points: ReadonlyArray<ValidPoint>,
  targetDayIndex: number,
  toleranceDays = 7
): ValidPoint | null {
  let best: ValidPoint | null = null;
  let bestDist = Infinity;

  for (const p of points) {
    const dist = Math.abs(p.dayIndex - targetDayIndex);
    if (dist <= toleranceDays && dist < bestDist) {
      best = p;
      bestDist = dist;
    }
  }
  return best;
}

function computeResidualStd(points: ReadonlyArray<ValidPoint>): number {
  const start = Math.max(3, points.length - 30);
  const residuals: number[] = [];

  for (let i = start; i < points.length; i += 1) {
    const winStart = Math.max(0, i - 7);
    const windowSlice = points.slice(winStart, i);
    if (windowSlice.length === 0) continue;
    const avg =
      windowSlice.reduce((acc, pt) => acc + pt.modal, 0) / windowSlice.length;
    const current = points[i];
    if (current) {
      residuals.push(current.modal - avg);
    }
  }

  if (residuals.length < 2) {
    return 0;
  }

  const meanRes = residuals.reduce((a, b) => a + b, 0) / residuals.length;
  const variance =
    residuals.reduce((acc, r) => acc + (r - meanRes) ** 2, 0) /
    (residuals.length - 1);

  return Math.sqrt(variance);
}

function computeRecentMean(points: ReadonlyArray<ValidPoint>, window = 30): number {
  const slice = points.slice(-window);
  if (slice.length === 0) return 0;
  return slice.reduce((acc, p) => acc + p.modal, 0) / slice.length;
}

function deriveConfidence(
  validCount: number,
  cv: number
): ConfidenceLevel {
  if (validCount >= 150 && cv < 0.08) {
    return "High";
  }
  if (validCount >= 60) {
    return "Medium";
  }
  return "Low";
}

function predictFromValid(
  valid: ReadonlyArray<ValidPoint>,
  horizonDays: number
): {
  days: ForecastDay[];
  confidence: ConfidenceLevel;
  reason: string;
} {
  const last = valid[valid.length - 1];
  if (!last) {
    return {
      days: [],
      confidence: "Low",
      reason: "Abhi data nahi mila",
    };
  }

  const maSlice = valid.slice(-14);
  const movingAvg =
    maSlice.reduce((acc, p) => acc + p.modal, 0) / maSlice.length;

  const trendSlice = valid.slice(-30);
  const rawSlope = computeOlsSlope(trendSlice);
  // Dampen slope slightly to prevent multi-day extrapolation overshoot
  const slopePerDay = rawSlope * 0.65;

  const first = valid[0];
  const hasFullYear =
    first !== undefined &&
    (last.dayIndex - first.dayIndex >= 360 || valid.length >= 250);
  const priorOrigin = hasFullYear
    ? findNearestByDay(valid, last.dayIndex - 365)
    : null;

  const residualStd = computeResidualStd(valid);
  const recentMean = computeRecentMean(valid, 30);
  const cv = recentMean > 0 ? residualStd / recentMean : 1;
  const confidence = deriveConfidence(valid.length, cv);

  const days: ForecastDay[] = [];
  for (let h = 1; h <= horizonDays; h += 1) {
    const date = addDaysIso(last.date, h);
    let seasonalAdj = 0;

    if (hasFullYear && priorOrigin) {
      const priorTarget = findNearestByDay(valid, last.dayIndex + h - 365);
      if (priorTarget) {
        seasonalAdj = (priorTarget.modal - priorOrigin.modal) * 0.35;
      }
    }

    const pred = movingAvg + slopePerDay * h + seasonalAdj;
    const band =
      residualStd > 0 ? residualStd : Math.max(1, Math.round(movingAvg * 0.005));
    const low = Math.max(0, Math.round(pred - band));
    const high = Math.max(low + 1, Math.round(pred + band));

    days.push({ date, low, high });
  }

  const trendSign = slopePerDay >= 0 ? "+" : "-";
  const cvPct = (cv * 100).toFixed(1);
  const seasonalText = hasFullYear ? " + 12m seasonal check" : "";
  const reason = `Based on ${valid.length} daily records (CV ${cvPct}%): 14-day avg ₹${Math.round(
    movingAvg
  ).toLocaleString("en-IN")}, ${trendSign}₹${Math.abs(slopePerDay).toFixed(
    1
  )}/day trend${seasonalText}.`;

  return { days, confidence, reason };
}

export function forecastSeries(
  series: PriceSeries,
  horizonDays = 7
): Forecast {
  const valid = extractValidPoints(series.points);
  if (valid.length < 2) {
    return {
      days: [],
      confidence: "Low",
      reason: "Abhi data nahi mila",
      method: "moving_avg_trend_seasonal",
      pastAccuracyMape: null,
      demo: series.demo,
    };
  }

  const { days, confidence, reason } = predictFromValid(valid, horizonDays);

  return {
    days,
    confidence,
    reason,
    method: "moving_avg_trend_seasonal",
    pastAccuracyMape: null,
    demo: series.demo,
  };
}

export function backtest(
  series: PriceSeries,
  horizonDays = 7
): BacktestResult {
  const valid = extractValidPoints(series.points);
  const minTrain = Math.min(30, Math.floor(valid.length / 2));

  if (valid.length < minTrain + horizonDays + 1 || minTrain < 5) {
    return {
      mape: null,
      evaluatedOrigins: 0,
      statusLabel: "Past accuracy: not yet measured",
    };
  }

  let absPctSum = 0;
  let count = 0;

  for (let origin = minTrain; origin < valid.length - horizonDays; origin += 1) {
    const trainSlice = valid.slice(0, origin + 1);
    const actualPoint = valid[origin + horizonDays];
    if (!actualPoint || actualPoint.modal <= 0) continue;

    const { days } = predictFromValid(trainSlice, horizonDays);
    const predDay = days[horizonDays - 1];
    if (!predDay) continue;

    const midPred = (predDay.low + predDay.high) / 2;
    absPctSum += Math.abs(actualPoint.modal - midPred) / actualPoint.modal;
    count += 1;
  }

  if (count === 0) {
    return {
      mape: null,
      evaluatedOrigins: 0,
      statusLabel: "Past accuracy: not yet measured",
    };
  }

  const mape = Number(((absPctSum / count) * 100).toFixed(2));
  return {
    mape,
    evaluatedOrigins: count,
    statusLabel: `Past accuracy (rolling MAPE): ${mape}% over ${count} checks`,
  };
}
