import type { DailyHealth, RunReference, RunReport } from "fit-context";

import { api } from "./api.ts";
import type { RunResult, Selection } from "./run-types.ts";

export async function fetchRuns(selection: Selection): Promise<RunResult> {
  switch (selection.kind) {
    case "recent":
      return {
        kind: "recent",
        runs: (await api(
          "/api/runs/recent?limit=10",
        )) as unknown as RunReference[],
      };
    case "latest":
      return {
        kind: "report",
        report: (await api("/api/runs/latest")) as unknown as RunReport,
      };
    case "report":
      return {
        kind: "report",
        report: (await api(
          `/api/runs/${selection.id}`,
        )) as unknown as RunReport,
      };
    case "bulk": {
      const query = new URLSearchParams(selection.startDate === undefined
        ? { count: String(selection.count) }
        : { startDate: selection.startDate });
      if (selection.details) query.set("details", selection.details);
      return { kind: "json", data: await api(`/api/runs/bulk?${query}`) };
    }
    case "health":
      return {
        kind: "health",
        health: (await api(
          `/api/health?days=${selection.days}`,
        )) as unknown as DailyHealth[],
      };
  }
}
