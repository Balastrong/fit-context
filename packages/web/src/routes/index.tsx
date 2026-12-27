import { createFileRoute } from "@tanstack/react-router";

import { App } from "../App.tsx";
import { DEFAULT_BULK_COUNT, MAX_BULK_COUNT, type RunSearch } from "../services/run-types.ts";
import { MAX_HEALTH_DAYS } from "fit-context";

const VIEWS = ["recent", "latest", "bulk", "health", "report"] as const;

export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>): RunSearch => {
    const rawView = search.view;
    if (!VIEWS.includes(rawView as (typeof VIEWS)[number])) return {};
    const view = rawView as (typeof VIEWS)[number];
    if (view === "report") {
      const id = search.id;
      return typeof id === "string" && id.length > 0
        ? { view: "report", id }
        : {};
    }
    if (view === "bulk") {
      if (search.details !== undefined && search.details !== "fit") {
        throw new Error("Bulk details must be 'fit' or omitted.");
      }
      const details = search.details === "fit" ? { details: "fit" as const } : {};
      if (search.startDate !== undefined) {
        if (search.count !== undefined) throw new Error("Choose either a bulk count or a start date.");
        if (typeof search.startDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(search.startDate)) {
          throw new Error("Bulk start date must use YYYY-MM-DD.");
        }
        return { view, startDate: search.startDate, ...details };
      }
      const count = search.count === undefined ? DEFAULT_BULK_COUNT : search.count;
      if (typeof count !== "number" || !Number.isInteger(count) || count < 1 || count > MAX_BULK_COUNT) {
        throw new Error(`Bulk count must be an integer between 1 and ${MAX_BULK_COUNT}.`);
      }
      return { view, count, ...details };
    }
    if (view === "health") {
      const days = Number(search.days ?? 7);
      return {
        view,
        days: Number.isInteger(days) && days >= 1 && days <= MAX_HEALTH_DAYS ? days : 7,
      };
    }
    return { view };
  },
  component: App,
});
