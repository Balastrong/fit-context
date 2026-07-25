import {
  BedDouble,
  CalendarDays,
  HeartPulse,
  MoonStar,
  Waves,
} from "lucide-react";
import type { ReactNode } from "react";
import type { DailyHealth } from "fit-context";

import { titleCase } from "../services/formatters.ts";

export function HealthReportView({
  health,
  action,
}: {
  health: DailyHealth[];
  action?: ReactNode;
}) {
  if (health.length === 0) {
    return (
      <p className="py-10 text-center text-sm text-muted-foreground">
        No health data is available for this period.
      </p>
    );
  }

  const newest = health[0]!.date;
  const oldest = health.at(-1)!.date;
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

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-lg font-semibold tracking-tight">
            Health history
          </h3>
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <CalendarDays className="size-3.5" />
            {formatCalendarDate(oldest)} – {formatCalendarDate(newest)}
            <span>·</span>
            {health.length} {health.length === 1 ? "day" : "days"}
          </p>
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat
          icon={<HeartPulse className="size-4" />}
          label="Avg resting HR"
          value={numberOrDash(averageRestingHeartRate)}
          unit={averageRestingHeartRate !== undefined ? "bpm" : undefined}
        />
        <Stat
          icon={<Waves className="size-4" />}
          label="Avg overnight HRV"
          value={numberOrDash(averageHrv)}
          unit={averageHrv !== undefined ? "ms" : undefined}
        />
        <Stat
          icon={<BedDouble className="size-4" />}
          label="Avg sleep"
          value={duration(averageSleep)}
        />
        <Stat
          icon={<MoonStar className="size-4" />}
          label="Avg sleep score"
          value={numberOrDash(averageSleepScore)}
          unit={averageSleepScore !== undefined ? "/100" : undefined}
        />
      </div>

      <div className="grid gap-2">
        <p className="flex items-center gap-1.5 text-sm font-semibold text-muted-foreground">
          <span className="text-primary">
            <CalendarDays className="size-4" />
          </span>
          Daily data
        </p>
        <div className="grid gap-2 sm:hidden">
          {health.map((day) => (
            <DailyCard key={day.date} day={day} />
          ))}
        </div>
        <div className="hidden overflow-hidden rounded-xl border sm:block">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-left font-medium">Date</th>
                <th className="px-3 py-2 text-left font-medium">Heart rate</th>
                <th className="px-3 py-2 text-left font-medium">HRV</th>
                <th className="px-3 py-2 text-left font-medium">Sleep</th>
                <th className="px-3 py-2 text-left font-medium">Stages</th>
              </tr>
            </thead>
            <tbody>
              {health.map((day) => (
                <tr key={day.date} className="border-t">
                  <td className="whitespace-nowrap px-3 py-2 font-medium">
                    {formatCalendarDate(day.date)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 tabular-nums">
                    <strong>{withUnit(day.heartRate?.restingBpm, "bpm")}</strong>
                    <SubMetric>
                      {withUnit(day.heartRate?.averageBpm, "bpm")} avg ·{" "}
                      {range(
                        day.heartRate?.minimumBpm,
                        day.heartRate?.maximumBpm,
                      )}{" "}
                      range
                    </SubMetric>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 tabular-nums">
                    <strong>
                      {withUnit(day.hrv?.overnightAverageMs, "ms")}
                    </strong>
                    <SubMetric>{status(day.hrv?.status)}</SubMetric>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 tabular-nums">
                    <strong>{duration(day.sleep?.totalSeconds)}</strong>
                    <SubMetric>
                      {day.sleep?.score !== undefined
                        ? `${day.sleep.score}/100 score`
                        : "— score"}
                    </SubMetric>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 tabular-nums">
                    <strong>{duration(day.sleep?.deepSeconds)} deep</strong>
                    <SubMetric>{duration(day.sleep?.remSeconds)} REM</SubMetric>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function Stat({
  icon,
  label,
  value,
  unit,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  unit?: string;
}) {
  return (
    <div className="rounded-xl border bg-card p-3">
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        {icon}
        {label}
      </div>
      <p className="mt-1 font-semibold tabular-nums">
        {value}
        {unit && (
          <span className="ml-1 text-xs font-normal text-muted-foreground">
            {unit}
          </span>
        )}
      </p>
    </div>
  );
}

function DailyCard({ day }: { day: DailyHealth }) {
  return (
    <div className="rounded-xl border bg-card p-3">
      <p className="mb-3 font-semibold">{formatCalendarDate(day.date)}</p>
      <div className="grid grid-cols-3 gap-3">
        <MobileMetric
          icon={<HeartPulse className="size-3.5" />}
          label="Resting HR"
          value={withUnit(day.heartRate?.restingBpm, "bpm")}
          detail={`${withUnit(day.heartRate?.averageBpm, "bpm")} avg`}
        />
        <MobileMetric
          icon={<Waves className="size-3.5" />}
          label="HRV"
          value={withUnit(day.hrv?.overnightAverageMs, "ms")}
          detail={status(day.hrv?.status)}
        />
        <MobileMetric
          icon={<BedDouble className="size-3.5" />}
          label="Sleep"
          value={duration(day.sleep?.totalSeconds)}
          detail={
            day.sleep?.score !== undefined
              ? `${day.sleep.score}/100 score`
              : "— score"
          }
        />
      </div>
    </div>
  );
}

function MobileMetric({
  icon,
  label,
  value,
  detail,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  detail: string;
}) {
  return (
    <div className="min-w-0">
      <p className="flex items-center gap-1 text-xs text-muted-foreground">
        {icon}
        {label}
      </p>
      <p className="mt-1 font-semibold tabular-nums">{value}</p>
      <p className="truncate text-xs text-muted-foreground">{detail}</p>
    </div>
  );
}

function SubMetric({ children }: { children: React.ReactNode }) {
  return (
    <p className="mt-0.5 text-xs font-normal text-muted-foreground">
      {children}
    </p>
  );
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

function duration(seconds: number | undefined): string {
  if (seconds === undefined) return "—";
  const totalMinutes = Math.round(seconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes}m`;
  return minutes === 0 ? `${hours}h` : `${hours}h ${minutes}m`;
}

function formatCalendarDate(value: string): string {
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

function numberOrDash(value: number | undefined): string {
  return value === undefined ? "—" : String(value);
}

function withUnit(value: number | undefined, unit: string): string {
  return value === undefined ? "—" : `${value} ${unit}`;
}

function status(value: string | undefined): string {
  return value ? titleCase(value.replaceAll("_", " ")) : "—";
}

function range(
  minimum: number | undefined,
  maximum: number | undefined,
): string {
  if (minimum === undefined && maximum === undefined) return "—";
  if (minimum === undefined) return `${maximum} max`;
  if (maximum === undefined) return `${minimum} min`;
  return `${minimum}–${maximum}`;
}
