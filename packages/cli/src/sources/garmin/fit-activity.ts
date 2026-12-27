import { Decoder, Stream } from "@garmin/fitsdk";
import { unzipSync } from "fflate";

import { GarminApiError, MAX_ACTIVITY_BYTES } from "./personal-api.ts";
import type { GarminDetails, GarminMetricRow, GarminSplits } from "./types.ts";

const METRICS = [
  "sumDistance",
  "sumMovingDuration",
  "directHeartRate",
  "directPower",
  "directDoubleCadence",
  "directElevation",
];

export function readFitActivity(bytes: Uint8Array): { splits: GarminSplits; details: GarminDetails } {
  let selected = false;
  let files;
  try {
    files = unzipSync(bytes, {
      filter: ({ name, size, originalSize }) => {
        if (selected || !/\.fit$/i.test(name) || name.startsWith("__MACOSX/")) return false;
        if (size > MAX_ACTIVITY_BYTES || originalSize > MAX_ACTIVITY_BYTES) {
          throw new GarminApiError("Garmin FIT activity is too large");
        }
        selected = true;
        return true;
      },
    });
  } catch (error) {
    if (error instanceof GarminApiError) throw error;
    throw new GarminApiError("Garmin returned an invalid activity archive", { cause: error });
  }
  const file = Object.values(files)[0];
  if (!file) return { splits: {}, details: {} };

  const decoder = new Decoder(Stream.fromBuffer(file));
  const { messages, errors } = decoder.read({ convertDateTimesToDates: true });
  if (errors.length) throw new GarminApiError("Garmin activity contains an invalid FIT file");

  const timer = (messages.eventMesgs ?? []).flatMap((event) => {
    if (event.event !== "timer" || !(event.timestamp instanceof Date)) return [];
    if (event.eventType === "start") return [{ time: +event.timestamp, running: true }];
    if (event.eventType === "stop" || event.eventType === "stopAll" ||
        event.eventType === "stopDisable" || event.eventType === "stopDisableAll") {
      return [{ time: +event.timestamp, running: false }];
    }
    return [];
  }).sort((a, b) => a.time - b.time);

  let index = 0;
  let stoppedAt: number | undefined;
  let pausedMs = 0;
  let lastTime = -Infinity;
  let lastDistance = 0;
  let startTime = timer.find((event) => event.running)?.time;
  const rows: GarminMetricRow[] = [];
  const heartRateAt = new Map<number, number>();
  for (const record of messages.recordMesgs ?? []) {
    const time = record.timestamp instanceof Date ? +record.timestamp : NaN;
    if (Number.isFinite(time) && record.heartRate) heartRateAt.set(time, record.heartRate);
    if (!Number.isFinite(time) || time < lastTime ||
        record.distance === undefined || !Number.isFinite(record.distance) ||
        record.distance < lastDistance) continue;

    while (timer[index] && timer[index]!.time <= time) {
      const event = timer[index++]!;
      if (!event.running) stoppedAt ??= event.time;
      else if (stoppedAt !== undefined) {
        pausedMs += event.time - stoppedAt;
        stoppedAt = undefined;
      }
    }
    const activeTime = (stoppedAt ?? time) - pausedMs;
    if (startTime !== undefined && activeTime < startTime) continue;
    startTime ??= activeTime;
    lastTime = time;
    lastDistance = record.distance;
    rows.push({ metrics: [
      record.distance,
      (activeTime - startTime) / 1000,
      record.heartRate ?? null,
      record.power ?? null,
      runningCadence(record.cadence, record.fractionalCadence) ?? null,
      record.enhancedAltitude ?? record.altitude ?? null,
    ] });
  }

  function recoveryChange(start: unknown, end: unknown) {
    if (!(start instanceof Date && end instanceof Date && end > start)) return undefined;
    const before = heartRateAt.get(+start);
    const after = heartRateAt.get(+end);
    return before && after ? after - before : undefined;
  }

  return {
    splits: { lapDTOs: (messages.lapMesgs ?? []).map((lap) => ({
      distance: lap.totalDistance,
      duration: lap.totalTimerTime ?? lap.totalElapsedTime,
      intensityType: lap.intensity,
      averageHeartRate: lap.avgHeartRate,
      maxHeartRate: lap.maxHeartRate,
      recoveryHeartRateChange: lap.intensity === "recovery" || lap.intensity === "rest"
        ? recoveryChange(lap.startTime, lap.timestamp)
        : undefined,
      averagePower: lap.avgPower,
      averageRunCadence: runningCadence(lap.avgRunningCadence ?? lap.avgCadence, lap.avgFractionalCadence),
      elevationGain: lap.totalAscent,
      elevationLoss: lap.totalDescent,
    })) },
    details: {
      metricDescriptors: METRICS.map((key, metricsIndex) => ({ key, metricsIndex })),
      activityDetailMetrics: rows,
    },
  };
}

function runningCadence(cycles: number | undefined, fraction = 0): number | undefined {
  return cycles === undefined ? undefined : (cycles + fraction) * 2;
}
