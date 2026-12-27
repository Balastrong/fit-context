import { MAX_HEALTH_DAYS, type DailyHealth, type RunReference, type RunReport } from "fit-context";

export const DEFAULT_BULK_COUNT = 50;
export const MAX_BULK_COUNT = 200;

export type BulkSelection = { kind: "bulk"; details?: "fit" } & (
  | { count: number; startDate?: never }
  | { startDate: string; count?: never }
);

export type Selection =
  | { kind: "recent" }
  | { kind: "latest" }
  | BulkSelection
  | { kind: "health"; days: number }
  | { kind: "report"; id: string };

export type RunResult =
  | { kind: "recent"; runs: RunReference[] }
  | { kind: "report"; report: RunReport }
  | { kind: "health"; health: DailyHealth[] }
  | { kind: "json"; data: unknown };

/** Shape of the `/` route's query params, used to drive `Selection` from the URL. */
export type RunSearch = {
  view?: Selection["kind"];
  id?: string;
  count?: number;
  startDate?: string;
  details?: "fit";
  days?: number;
};

export function selectionToSearch(selection: Selection | null): RunSearch {
  if (selection === null) return {};
  if (selection.kind === "report") return { view: "report", id: selection.id };
  if (selection.kind === "bulk") {
    const details = selection.details ? { details: selection.details } : {};
    return selection.startDate === undefined
      ? { view: "bulk", count: selection.count, ...details }
      : { view: "bulk", startDate: selection.startDate, ...details };
  }
  if (selection.kind === "health")
    return { view: "health", days: selection.days };
  return { view: selection.kind };
}

export function searchToSelection(search: RunSearch): Selection | null {
  switch (search.view) {
    case "recent":
      return { kind: "recent" };
    case "latest":
      return { kind: "latest" };
    case "bulk": {
      const details = search.details ? { details: search.details } : {};
      return search.startDate === undefined
        ? { kind: "bulk", count: search.count ?? DEFAULT_BULK_COUNT, ...details }
        : { kind: "bulk", startDate: search.startDate, ...details };
    }
    case "health":
      return {
        kind: "health",
        days:
          Number.isInteger(search.days) &&
          (search.days ?? 0) >= 1 &&
          (search.days ?? 0) <= MAX_HEALTH_DAYS
            ? search.days!
            : 7,
      };
    case "report":
      return search.id ? { kind: "report", id: search.id } : null;
    default:
      return null;
  }
}
