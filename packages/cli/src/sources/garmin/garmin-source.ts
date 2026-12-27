import type {
  DailyHealth,
  RunReference,
  RunReport,
  RunSource,
  RunSummary,
  WorkoutPhaseSummary,
} from "../../types.ts";
import { GarminApiClient, GarminApiError } from "./personal-api.ts";
import { readFitActivity } from "./fit-activity.ts";
import { normalizeGarminRun, normalizeGarminSegments } from "./normalize.ts";
import type { GarminActivity } from "./types.ts";

export const MAX_HEALTH_DAYS = 366;

export class GarminSource implements RunSource {
  readonly id = "garmin";
  readonly displayName = "Garmin Connect";
  readonly #client: GarminApiClient;

  constructor(apiKey = process.env.GARMIN_PERSONAL_API_KEY) {
    this.#client = new GarminApiClient(apiKey);
  }

  async recentRuns(limit: number): Promise<RunReference[]> {
    return (await this.runSummaries(limit)).map(({ id, name, start, distanceKm }) =>
      compact({ id, name, start, distanceKm })
    );
  }

  async runSummaries(filter: number | { startDate: string }, includeFit = false): Promise<RunSummary[]> {
    const limit = typeof filter === "number" ? filter : Infinity;
    const startDate = typeof filter === "number" ? undefined : filter.startDate;
    if (startDate !== undefined && !isCalendarDate(startDate)) {
      throw new Error("Run start date must use YYYY-MM-DD and be a valid calendar date");
    }

    const runs: GarminActivity[] = [];
    let start = 0;
    while (runs.length < limit) {
      const pageSize = Math.min(limit - runs.length, 100);
      const query = new URLSearchParams({
        activityType: "running",
        limit: String(pageSize),
        start: String(start),
        excludeChildren: "false",
      });
      if (startDate !== undefined) query.set("startDate", startDate);
      const activities = await this.#client.get<GarminActivity[]>(
        `/activitylist-service/activities/search/activities?${query}`,
      );
      runs.push(...activities.filter(isRun));
      if (activities.length < pageSize) break;
      start += activities.length;
    }
    const summaries = runs.slice(0, limit).map(toRunSummary);
    if (!includeFit) return summaries;
    return mapWithConcurrency(summaries, 3, async (run): Promise<RunSummary> => {
      try {
        const archive = await this.#client.downloadActivity(run.id);
        if (archive) {
          const { splits, details } = readFitActivity(archive);
          const segments = normalizeGarminSegments(splits, details);
          if (segments.splitsPerKm.length || segments.recordedLaps.length) {
            return { ...run, fit: { status: "available", ...segments } };
          }
        }
        return { ...run, fit: { status: "unavailable" } };
      } catch (error) {
        if (!(error instanceof GarminApiError)) throw error;
        throw new GarminApiError(`FIT download or decoding failed for activity ${run.id}: ${error.message}`, { cause: error });
      }
    });
  }

  async getRun(id: string): Promise<RunReport> {
    if (!/^\d+$/.test(id) || /^0+$/.test(id)) throw new Error("Invalid Garmin activity ID");
    const activity = await this.#client.get<GarminActivity>(`/activity-service/activity/${id}`);
    const archive = await this.#client.downloadActivity(id);
    const { splits, details } = archive ? readFitActivity(archive) : {};
    return normalizeGarminRun({ ...activity, activityId: activity.activityId ?? id }, splits, details);
  }

  async dailyHealth(days: number, endDate = localDate(new Date())): Promise<DailyHealth[]> {
    if (!Number.isInteger(days) || days < 1 || days > MAX_HEALTH_DAYS) {
      throw new Error(`Health days must be an integer between 1 and ${MAX_HEALTH_DAYS}`);
    }
    if (!isCalendarDate(endDate)) {
      throw new Error("Health end date must use YYYY-MM-DD");
    }

    const dates = previousDates(days, endDate);
    const health: DailyHealth[] = [];
    for (const [index, date] of dates.entries()) {
      const [heartRate, hrv, sleep] = await Promise.all([
        this.#client.getOptional<Record<string, unknown>>(
          `/wellness-service/wellness/dailyHeartRate?date=${date}`,
        ),
        this.#client.getOptional<Record<string, unknown>>(`/hrv-service/hrv/${date}`),
        this.#client.getOptional<Record<string, unknown>>(
          `/sleep-service/sleep/dailySleep?date=${date}`,
        ),
      ]);
      health.push(normalizeDailyHealth(date, heartRate, hrv, sleep));
      if (index < dates.length - 1) await delay(250);
    }
    return health;
  }
}

function isRun(activity: GarminActivity): boolean {
  const type = activity.activityType?.typeKey ?? activity.activityTypeDTO?.typeKey ?? "";
  return type.toLowerCase().includes("run");
}

function toRunSummary(raw: GarminActivity): RunSummary {
  const activity = { ...raw.summaryDTO, ...raw };
  const distanceM = numberValue(activity, "distance");
  return compact({
    id: String(raw.activityId),
    name: raw.activityName ?? "Run",
    start: textValue(activity, "startTimeLocal", "startTimeGMT"),
    location: textValue(activity, "locationName"),
    distanceKm: distanceM === undefined ? undefined : round(distanceM / 1000, 2),
    movingSeconds: numberValue(activity, "movingDuration", "duration"),
    elapsedSeconds: numberValue(activity, "elapsedDuration"),
    averageHeartRateBpm: roundedValue(activity, "averageHR", "averageHeartRate"),
    maxHeartRateBpm: roundedValue(activity, "maxHR", "maxHeartRate"),
    averageCadenceSpm: roundedValue(
      activity,
      "averageRunningCadenceInStepsPerMinute",
      "averageRunCadence",
      "averageCadence",
    ),
    caloriesKcal: roundedValue(activity, "calories", "caloriesConsumed"),
    averagePowerW: roundedValue(activity, "averagePower", "avgPower"),
    maxPowerW: roundedValue(activity, "maxPower"),
    elevationGainM: roundedValue(activity, "elevationGain", "totalAscent"),
    elevationLossM: roundedValue(activity, "elevationLoss", "totalDescent"),
    aerobicEffect: numberValue(activity, "aerobicTrainingEffect", "trainingEffect"),
    anaerobicEffect: numberValue(activity, "anaerobicTrainingEffect"),
    workoutPhases: workoutPhases(activity),
  });
}

function workoutPhases(activity: Record<string, unknown>): WorkoutPhaseSummary[] | undefined {
  if (!Array.isArray(activity.splitSummaries)) return undefined;
  const phases = activity.splitSummaries.flatMap((value) => {
    if (!value || typeof value !== "object") return [];
    const split = value as Record<string, unknown>;
    const splitType = textValue(split, "splitType");
    if (!splitType?.startsWith("INTERVAL_")) return [];
    const distanceM = numberValue(split, "distance");
    return [compact({
      type: splitType.slice("INTERVAL_".length).toLowerCase(),
      count: roundedValue(split, "noOfSplits"),
      durationSeconds: numberValue(split, "duration"),
      distanceKm: distanceM === undefined ? undefined : round(distanceM / 1000, 2),
    })];
  });
  const order = new Map(["warmup", "active", "recovery", "cooldown"].map((type, index) => [type, index]));
  phases.sort((left, right) => (order.get(left.type) ?? 99) - (order.get(right.type) ?? 99));
  return phases.length > 0 ? phases : undefined;
}

function numberValue(object: Record<string, unknown>, ...keys: string[]): number | undefined {
  for (const key of keys) {
    const value = object[key];
    if (typeof value === "number" && Number.isFinite(value)) return value;
  }
  return undefined;
}

function roundedValue(object: Record<string, unknown>, ...keys: string[]): number | undefined {
  const value = numberValue(object, ...keys);
  return value === undefined ? undefined : Math.round(value);
}

function textValue(object: Record<string, unknown>, ...keys: string[]): string | undefined {
  for (const key of keys) {
    if (typeof object[key] === "string") return object[key];
  }
  return undefined;
}

function text(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function round(value: number, places: number): number {
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
}

function compact<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined)) as T;
}

function normalizeDailyHealth(
  date: string,
  heartRateRaw: Record<string, unknown> | undefined,
  hrvRaw: Record<string, unknown> | undefined,
  sleepRaw: Record<string, unknown> | undefined,
): DailyHealth {
  const heartRateValues = Array.isArray(heartRateRaw?.heartRateValues)
    ? heartRateRaw.heartRateValues.flatMap((sample) => {
        if (!Array.isArray(sample)) return [];
        const value = sample[1];
        return typeof value === "number" && Number.isFinite(value) && value > 0
          ? [value]
          : [];
      })
    : [];
  const averageHeartRate =
    heartRateValues.length > 0
      ? Math.round(
          heartRateValues.reduce((total, value) => total + value, 0) /
            heartRateValues.length,
        )
      : undefined;
  const heartRate = compact({
    restingBpm: roundedValue(heartRateRaw ?? {}, "restingHeartRate"),
    minimumBpm:
      roundedValue(heartRateRaw ?? {}, "minHeartRate") ??
      (heartRateValues.length ? Math.min(...heartRateValues) : undefined),
    maximumBpm:
      roundedValue(heartRateRaw ?? {}, "maxHeartRate") ??
      (heartRateValues.length ? Math.max(...heartRateValues) : undefined),
    averageBpm:
      roundedValue(heartRateRaw ?? {}, "averageHeartRate", "avgHeartRate") ??
      averageHeartRate,
    sampleCount: heartRateValues.length || undefined,
  });

  const hrvSummary = objectValue(hrvRaw, "hrvSummary") ?? hrvRaw ?? {};
  const hrv = compact({
    overnightAverageMs: roundedValue(
      hrvSummary,
      "lastNightAvg",
      "lastNightAverage",
      "overnightAvg",
    ),
    fiveMinuteHighMs: roundedValue(
      hrvSummary,
      "lastNight5MinHigh",
      "fiveMinuteHigh",
    ),
    weeklyAverageMs: roundedValue(hrvSummary, "weeklyAvg", "weeklyAverage"),
    status: textValue(hrvSummary, "status", "hrvStatus"),
  });

  const sleepDto = objectValue(sleepRaw, "dailySleepDTO") ?? sleepRaw ?? {};
  const sleepScores = objectValue(sleepDto, "sleepScores");
  const overallScore = objectValue(sleepScores, "overall");
  const sleep = compact({
    totalSeconds: roundedValue(sleepDto, "sleepTimeSeconds"),
    deepSeconds: roundedValue(sleepDto, "deepSleepSeconds"),
    lightSeconds: roundedValue(sleepDto, "lightSleepSeconds"),
    remSeconds: roundedValue(sleepDto, "remSleepSeconds"),
    awakeSeconds: roundedValue(sleepDto, "awakeSleepSeconds"),
    score:
      roundedValue(overallScore ?? {}, "value") ??
      roundedValue(sleepDto, "overallSleepScore", "sleepScore"),
    start: timestampValue(sleepDto, "sleepStartTimestampGMT"),
    end: timestampValue(sleepDto, "sleepEndTimestampGMT"),
  });

  return compact({
    date,
    heartRate: Object.keys(heartRate).length ? heartRate : undefined,
    hrv: Object.keys(hrv).length ? hrv : undefined,
    sleep: Object.keys(sleep).length ? sleep : undefined,
  });
}

function objectValue(
  object: Record<string, unknown> | undefined,
  key: string,
): Record<string, unknown> | undefined {
  const value = object?.[key];
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function timestampValue(
  object: Record<string, unknown>,
  ...keys: string[]
): string | undefined {
  for (const key of keys) {
    const value = object[key];
    if (typeof value === "string" && value) return value;
    if (typeof value === "number" && Number.isFinite(value)) {
      return new Date(value).toISOString();
    }
  }
  return undefined;
}

function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function localDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = calendarDateParts(value);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

function previousDates(days: number, endDate: string): string[] {
  const [year, month, day] = calendarDateParts(endDate);
  const end = new Date(Date.UTC(year, month - 1, day));
  return Array.from({ length: days }, (_, index) => {
    const date = new Date(end);
    date.setUTCDate(end.getUTCDate() - index);
    return date.toISOString().slice(0, 10);
  });
}

function calendarDateParts(value: string): [number, number, number] {
  const parts = value.split("-");
  return [Number(parts[0]), Number(parts[1]), Number(parts[2])];
}

async function mapWithConcurrency<T, R>(
  values: T[],
  concurrency: number,
  operation: (value: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(values.length);
  let next = 0;
  let failed = false;
  await Promise.all(
    Array.from({ length: Math.min(concurrency, values.length) }, async () => {
      while (!failed && next < values.length) {
        const index = next++;
        try {
          results[index] = await operation(values[index]!);
        } catch (error) {
          failed = true;
          throw error;
        }
      }
    }),
  );
  return results;
}
