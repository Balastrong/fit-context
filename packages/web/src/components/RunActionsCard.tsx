import { useState } from "react";
import { MAX_HEALTH_DAYS } from "fit-context";
import {
  HeartPulse,
  Layers,
  Search,
  Timer,
  Zap,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";

import { DEFAULT_BULK_COUNT, MAX_BULK_COUNT, type BulkSelection, type Selection } from "../services/run-types.ts";

export function RunActionsCard({
  selection,
  fetching,
  onSelect,
}: {
  selection: Selection | null;
  fetching: boolean;
  onSelect: (selection: Selection) => void;
}) {
  const [activityId, setActivityId] = useState("");
  const [healthDays, setHealthDays] = useState(
    selection?.kind === "health" ? String(selection.days) : "7",
  );
  const bulk = selection?.kind === "bulk" ? selection : undefined;

  return (
    <Card className="shadow-sm">
      <CardContent className="grid gap-5">
        <div className="grid gap-2 sm:grid-cols-2">
          <RunAction
            active={selection?.kind === "recent"}
            disabled={fetching}
            icon={<Timer className="size-4 text-primary" />}
            title="Recent 10"
            description="Latest activities"
            onClick={() => onSelect({ kind: "recent" })}
          />
          <RunAction
            active={selection?.kind === "latest"}
            disabled={fetching}
            icon={<Zap className="size-4 text-primary" />}
            title="Latest run"
            description="Most recent run"
            onClick={() => onSelect({ kind: "latest" })}
          />
          <div className="flex items-start gap-2">
            <RunAction
              active={selection?.kind === "health"}
              disabled={
                fetching ||
                !Number.isInteger(Number(healthDays)) ||
                Number(healthDays) < 1 ||
                Number(healthDays) > MAX_HEALTH_DAYS
              }
              className="flex-1"
              icon={<HeartPulse className="size-4 text-primary" />}
              title="Health"
              description="Heart rate, HRV & sleep"
              onClick={() =>
                onSelect({ kind: "health", days: Number(healthDays) })
              }
            />
            <div className="grid w-20 content-center gap-1">
              <Label htmlFor="health-days" className="text-xs">
                Days
              </Label>
              <Input
                id="health-days"
                inputMode="numeric"
                value={healthDays}
                onChange={(event) => setHealthDays(event.target.value)}
                aria-label="Health history days"
              />
            </div>
          </div>
          <BulkExportForm
            key={`${bulk?.startDate ?? bulk?.count ?? DEFAULT_BULK_COUNT}:${bulk?.details ?? ""}`}
            selection={bulk}
            fetching={fetching}
            onSelect={onSelect}
          />
        </div>
        <Separator />
        <div className="flex items-end gap-2">
          <div className="grid flex-1 gap-2">
            <Label htmlFor="activity">Look up an activity</Label>
            <Input
              id="activity"
              inputMode="numeric"
              placeholder="Activity ID"
              value={activityId}
              onChange={(event) => setActivityId(event.target.value)}
            />
          </div>
          <Button
            onClick={() => onSelect({ kind: "report", id: activityId })}
            disabled={fetching || !/^\d+$/.test(activityId)}
          >
            <Search className="size-4" />
            Show
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function BulkExportForm({
  selection,
  fetching,
  onSelect,
}: {
  selection?: BulkSelection;
  fetching: boolean;
  onSelect: (selection: Selection) => void;
}) {
  const [byDate, setByDate] = useState(selection?.startDate !== undefined);
  return (
    <form
      className="grid items-end gap-2 sm:grid-cols-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (fetching) return;
        const fields = new FormData(event.currentTarget);
        const details = fields.has("includeFit") ? { details: "fit" as const } : {};
        onSelect(byDate
          ? { kind: "bulk", startDate: String(fields.get("startDate")), ...details }
          : { kind: "bulk", count: Number(fields.get("count")), ...details });
      }}
    >
      <div className="grid gap-1">
        <Label htmlFor="bulk-mode" className="text-xs">Export by</Label>
        <select
          id="bulk-mode"
          className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
          value={byDate ? "date" : "count"}
          onChange={(event) => setByDate(event.target.value === "date")}
        >
          <option value="count">Latest N runs</option>
          <option value="date">Runs from a date</option>
        </select>
      </div>
      {byDate ? (
        <div className="grid gap-1">
          <Label htmlFor="bulk-start-date" className="text-xs">Start date (inclusive)</Label>
          <Input id="bulk-start-date" name="startDate" type="date" required defaultValue={selection?.startDate} />
        </div>
      ) : (
        <div className="grid gap-1">
          <Label htmlFor="bulk-count" className="text-xs">Runs</Label>
          <Input
            id="bulk-count"
            name="count"
            type="number"
            min={1}
            max={MAX_BULK_COUNT}
            step={1}
            required
            defaultValue={selection?.count ?? DEFAULT_BULK_COUNT}
          />
        </div>
      )}
      <Button type="submit" variant={selection ? "default" : "outline"} disabled={fetching}>
        <Layers className="size-4" />
        Bulk export
      </Button>
      <label className="flex items-start gap-2 text-sm sm:col-span-3">
        <input
          type="checkbox"
          name="includeFit"
          className="mt-1 accent-primary"
          defaultChecked={selection?.details === "fit"}
        />
        <span>
          Include laps and kilometre splits (FIT)
          <span className="block text-xs text-muted-foreground">
            Adds pace and average heart rate by segment where available. Slower: one download per run.
          </span>
        </span>
      </label>
    </form>
  );
}

function RunAction({
  active,
  disabled,
  icon,
  title,
  description,
  onClick,
  className,
}: {
  active: boolean;
  disabled: boolean;
  icon: React.ReactNode;
  title: string;
  description: string;
  onClick: () => void;
  className?: string;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      data-active={active}
      className={`h-auto flex-col items-start gap-1 py-3 data-[active=true]:border-primary data-[active=true]:bg-primary/5 ${className ?? ""}`}
      onClick={onClick}
      disabled={disabled}
    >
      <span className="flex items-center gap-2 font-semibold">
        {icon}
        {title}
      </span>
      <span className="text-xs font-normal text-muted-foreground">
        {description}
      </span>
    </Button>
  );
}
