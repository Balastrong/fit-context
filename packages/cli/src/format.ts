import type { DailyHealth, RunReport } from "./types.ts";

export function toMarkdown(report: RunReport): string {
  const run = report.run;
  const lines = [
    "# Fitness context",
    "",
    `- Run: ${run.name ?? "Run"} (${run.start ?? "unknown date"})`,
    ...(run.sport ? [`- Sport: ${run.sport.replaceAll("_", " ")}`] : []),
    `- Distance: ${display(run.distanceKm)} km`,
    `- Time: ${run.movingTime ?? "n/a"} moving, ${run.elapsedTime ?? "n/a"} elapsed`,
    `- Average pace: ${run.averagePacePerKm ?? "n/a"}/km`,
    `- Elevation: ${display(run.elevationGainM)} m gain, ${display(run.elevationLossM)} m loss${elevationRange(run.minElevationM, run.maxElevationM)}`,
  ];

  const effort = report.effort;
  if (effort) {
    const bits: string[] = [];
    if (effort.averageHeartRateBpm !== undefined) {
      bits.push(
        `HR ${effort.averageHeartRateBpm} avg / ${display(effort.maxHeartRateBpm)} max bpm`,
      );
    }
    if (effort.averageCadenceSpm !== undefined)
      bits.push(`cadence ${effort.averageCadenceSpm} spm`);
    if (effort.caloriesKcal !== undefined)
      bits.push(`${effort.caloriesKcal} kcal`);
    if (bits.length) lines.push(`- Effort: ${bits.join("; ")}`);
    if (effort.averagePowerW !== undefined) {
      lines.push(
        `- Power: ${effort.averagePowerW} W average, ${display(effort.normalizedPowerW)} W normalized, ${display(effort.maxPowerW)} W max`,
      );
    }
  }

  if (report.training) {
    const bits: string[] = [];
    const training = report.training;
    if (training.aerobicEffect !== undefined)
      bits.push(`aerobic effect ${training.aerobicEffect}`);
    if (training.anaerobicEffect !== undefined)
      bits.push(`anaerobic effect ${training.anaerobicEffect}`);
    if (training.primaryBenefit)
      bits.push(training.primaryBenefit.replaceAll("_", " ").toLowerCase());
    if (training.selfReportedRpe !== undefined)
      bits.push(`self-reported RPE ${training.selfReportedRpe}/10`);
    if (training.workoutFeel !== undefined)
      bits.push(`workout feel ${workoutFeelLabel(training.workoutFeel)} (${training.workoutFeel}/100)`);
    if (bits.length) lines.push(`- Training: ${bits.join("; ")}`);
  }

  if (report.runningDynamics) {
    const bits: string[] = [];
    const dynamics = report.runningDynamics;
    if (dynamics.gradeAdjustedPacePerKm)
      bits.push(`GAP ${dynamics.gradeAdjustedPacePerKm}/km`);
    if (dynamics.strideLengthCm !== undefined)
      bits.push(`stride ${dynamics.strideLengthCm} cm`);
    if (dynamics.verticalOscillationCm !== undefined)
      bits.push(`vertical oscillation ${dynamics.verticalOscillationCm} cm`);
    if (dynamics.verticalRatioPercent !== undefined)
      bits.push(`vertical ratio ${dynamics.verticalRatioPercent}%`);
    if (dynamics.groundContactTimeMs !== undefined)
      bits.push(`ground contact ${dynamics.groundContactTimeMs} ms`);
    if (bits.length) lines.push(`- Running dynamics: ${bits.join("; ")}`);
  }

  if (report.impact) {
    const bits: string[] = [];
    if (report.impact.bodyBatteryChange !== undefined)
      bits.push(`Body Battery ${report.impact.bodyBatteryChange}`);
    if (report.impact.estimatedSweatLossMl !== undefined)
      bits.push(
        `estimated sweat loss ${report.impact.estimatedSweatLossMl} ml`,
      );
    if (bits.length) lines.push(`- Impact: ${bits.join("; ")}`);
  }

  if (report.environment) {
    const environment = report.environment;
    const bits: string[] = [];
    if (environment.conditions) bits.push(environment.conditions.toLowerCase());
    if (environment.temperatureC !== undefined)
      bits.push(`${environment.temperatureC} °C${environment.temperatureSource === "activity" ? " recorded" : ""}`);
    if (environment.apparentTemperatureC !== undefined)
      bits.push(`feels like ${environment.apparentTemperatureC} °C`);
    if (environment.relativeHumidityPercent !== undefined)
      bits.push(`${environment.relativeHumidityPercent}% humidity`);
    if (environment.windSpeedKph !== undefined)
      bits.push(`${environment.windSpeedKph} km/h wind${environment.windDirection ? ` ${environment.windDirection}` : ""}`);
    if (bits.length) lines.push(`- Environment: ${bits.join("; ")}`);
  }

  if (report.heartRateZones?.length) {
    lines.push(`- HR zones: ${report.heartRateZones.map((zone) =>
      `Z${zone.zone} ${formatSeconds(zone.seconds)}${zone.lowerBoundaryBpm !== undefined ? ` (≥${zone.lowerBoundaryBpm} bpm)` : ""}`
    ).join("; ")}`);
  }

  if (report.pacing) {
    const { firstHalf, secondHalf, powerHrDecouplingPercent } = report.pacing;
    lines.push("", "## Pacing by distance", "");
    for (const [label, half] of [["First", firstHalf], ["Second", secondHalf]] as const) {
      const bits = [`${half.pacePerKm}/km`];
      if (half.averageHeartRateBpm !== undefined) bits.push(`${half.averageHeartRateBpm} bpm`);
      if (half.averagePowerW !== undefined) bits.push(`${half.averagePowerW} W`);
      lines.push(`- ${label} half: ${bits.join(", ")}`);
    }
    if (powerHrDecouplingPercent !== undefined) {
      lines.push(`- Power/HR decoupling: ${powerHrDecouplingPercent}% (interpret only for steady efforts)`);
    }
  }

  if (report.splitsPerKm?.length) {
    lines.push(
      "",
      "## Kilometre splits",
      "",
      "| km | pace | GAP | avg HR | avg power | cadence | elev Δ |",
      "|---:|:---:|:---:|---:|---:|---:|---:|",
    );
    for (const split of report.splitsPerKm) {
      lines.push(
        `| ${split.km} | ${split.pacePerKm ?? "—"} | ${split.gradeAdjustedPacePerKm ?? "—"} | ${unit(split.averageHeartRateBpm, "bpm")} | ${unit(split.averagePowerW, "W")} | ${unit(split.averageCadenceSpm, "spm")} | ${signedUnit(split.elevationChangeM, "m")} |`,
      );
    }
  }

  if (report.recordedLaps?.length) {
    lines.push(
      "",
      "## Workout splits",
      "",
      "| lap | type | distance | pace | time | GAP | avg HR | max HR | recovery HR Δ | avg power | cadence | elevation |",
      "|---:|:---:|---:|:---:|:---:|:---:|---:|---:|---:|---:|---:|:---:|",
    );
    for (const lap of report.recordedLaps) {
      lines.push(
        `| ${lap.lap} | ${lap.type ?? "—"} | ${display(lap.distanceKm)} km | ${lap.pacePerKm ?? "—"} | ${lap.time ?? "—"} | ${lap.gradeAdjustedPacePerKm ?? "—"} | ${unit(lap.averageHeartRateBpm, "bpm")} | ${unit(lap.maxHeartRateBpm, "bpm")} | ${signedUnit(lap.recoveryHeartRateChangeBpm, "bpm")} | ${unit(lap.averagePowerW, "W")} | ${unit(lap.averageCadenceSpm, "spm")} | ${lapElevation(lap.elevationGainM, lap.elevationLossM)} |`,
      );
    }
  }

  lines.push("", `Source ID: ${report.source.id} ${report.source.activityId}`);
  return `${lines.join("\n")}\n`;
}

export function toHealthMarkdown(health: DailyHealth[]): string {
  const lines = ["# Health stats", ""];
  if (health.length === 0) {
    return `${lines.concat("No health data available.").join("\n")}\n`;
  }

  const newest = health[0]!.date;
  const oldest = health.at(-1)!.date;
  lines.push(
    `- Period: ${oldest} to ${newest} (${health.length} ${health.length === 1 ? "day" : "days"})`,
  );

  const averageRestingHeartRate = average(
    health.map((day) => day.heartRate?.restingBpm),
  );
  const averageHrv = average(
    health.map((day) => day.hrv?.overnightAverageMs),
  );
  const averageSleep = average(
    health.map((day) => day.sleep?.totalSeconds),
  );
  const averageSleepScore = average(
    health.map((day) => day.sleep?.score),
  );
  if (averageRestingHeartRate !== undefined) {
    lines.push(`- Average resting HR: ${averageRestingHeartRate} bpm`);
  }
  if (averageHrv !== undefined) {
    lines.push(`- Average overnight HRV: ${averageHrv} ms`);
  }
  if (averageSleep !== undefined) {
    lines.push(`- Average sleep: ${formatDuration(averageSleep)}`);
  }
  if (averageSleepScore !== undefined) {
    lines.push(`- Average sleep score: ${averageSleepScore}/100`);
  }

  lines.push(
    "",
    "## Daily data",
    "",
    "| Date | Resting HR | Avg HR | HR range | Overnight HRV | 5-min high | HRV status | Sleep | Deep | REM | Sleep score |",
    "|:---|---:|---:|:---:|---:|---:|:---:|---:|---:|---:|---:|",
  );
  for (const day of health) {
    lines.push(
      `| ${day.date} | ${unit(day.heartRate?.restingBpm, "bpm")} | ${unit(day.heartRate?.averageBpm, "bpm")} | ${range(day.heartRate?.minimumBpm, day.heartRate?.maximumBpm, "bpm")} | ${unit(day.hrv?.overnightAverageMs, "ms")} | ${unit(day.hrv?.fiveMinuteHighMs, "ms")} | ${readableStatus(day.hrv?.status)} | ${duration(day.sleep?.totalSeconds)} | ${duration(day.sleep?.deepSeconds)} | ${duration(day.sleep?.remSeconds)} | ${score(day.sleep?.score)} |`,
    );
  }

  lines.push("", "Source: Garmin Connect");
  return `${lines.join("\n")}\n`;
}

function elevationRange(minimum: number | undefined, maximum: number | undefined): string {
  return minimum !== undefined && maximum !== undefined
    ? `; ${minimum}–${maximum} m range`
    : "";
}

function workoutFeelLabel(value: number): string {
  if (value >= 100) return "very strong";
  if (value >= 75) return "strong";
  if (value >= 50) return "normal";
  if (value >= 25) return "weak";
  return "very weak";
}

function formatSeconds(seconds: number): string {
  const whole = Math.max(0, Math.round(seconds));
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const remainder = whole % 60;
  return hours
    ? `${hours}:${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`
    : `${minutes}:${String(remainder).padStart(2, "0")}`;
}

function unit(value: number | undefined, suffix: string): string {
  return value === undefined ? "—" : `${value} ${suffix}`;
}

function signedUnit(value: number | undefined, suffix: string): string {
  return value === undefined ? "—" : `${value > 0 ? "+" : ""}${value} ${suffix}`;
}

function lapElevation(gain: number | undefined, loss: number | undefined): string {
  if (gain === undefined && loss === undefined) return "—";
  return `+${gain ?? "—"}/-${loss ?? "—"} m`;
}

function display(value: unknown, fallback = "n/a"): string {
  return value === undefined || value === null ? fallback : String(value);
}

function average(values: (number | undefined)[]): number | undefined {
  const available = values.filter(
    (value): value is number => value !== undefined,
  );
  if (available.length === 0) return undefined;
  return Math.round(
    available.reduce((total, value) => total + value, 0) / available.length,
  );
}

function formatDuration(seconds: number): string {
  const totalMinutes = Math.round(seconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes}m`;
  return minutes === 0 ? `${hours}h` : `${hours}h ${minutes}m`;
}

function duration(value: number | undefined): string {
  return value === undefined ? "—" : formatDuration(value);
}

function range(
  minimum: number | undefined,
  maximum: number | undefined,
  suffix: string,
): string {
  if (minimum === undefined && maximum === undefined) return "—";
  if (minimum === undefined) return `${maximum} ${suffix} max`;
  if (maximum === undefined) return `${minimum} ${suffix} min`;
  return `${minimum}–${maximum} ${suffix}`;
}

function score(value: number | undefined): string {
  return value === undefined ? "—" : `${value}/100`;
}

function readableStatus(value: string | undefined): string {
  return value
    ? value.replaceAll("_", " ").toLowerCase()
    : "—";
}
