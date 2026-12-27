import "@tanstack/react-start/server-only";

import { GarminApiError, MAX_HEALTH_DAYS, GarminSource, getMostRecentRun, isCalendarDate } from "fit-context";

import { DEFAULT_BULK_COUNT, MAX_BULK_COUNT } from "./run-types.ts";

const source = new GarminSource();

export async function apiResponse(
  request: Request,
  handler: () => Promise<unknown>,
): Promise<Response> {
  const { hostname } = new URL(request.url);
  const fetchSite = request.headers.get("sec-fetch-site");
  if (!["127.0.0.1", "localhost", "[::1]"].includes(hostname) ||
      (fetchSite !== null && fetchSite !== "same-origin" && fetchSite !== "none")) {
    return json(403, { error: "Fit Context is only available locally" });
  }
  if (!process.env.GARMIN_PERSONAL_API_KEY?.trim()) {
    return json(503, { error: "Set GARMIN_PERSONAL_API_KEY in .env and restart Fit Context" });
  }
  try {
    return json(200, await handler());
  } catch (error) {
    if (error instanceof HttpError) return json(400, { error: error.message });
    if (error instanceof GarminApiError) return json(502, { error: error.message });
    console.error(error);
    return json(500, { error: "Internal server error" });
  }
}

export function recentRuns(request: Request) {
  return source.recentRuns(queryLimit(request, "limit", 10));
}

export function bulkRuns(request: Request) {
  const { searchParams } = new URL(request.url);
  const details = searchParams.get("details");
  if (details !== null && details !== "fit") throw new HttpError("Details must be 'fit' or omitted");
  const startDate = searchParams.get("startDate");
  if (startDate !== null) {
    if (searchParams.has("count")) throw new HttpError("Choose either a count or a start date");
    if (!isCalendarDate(startDate)) throw new HttpError("Start date must be a valid YYYY-MM-DD date");
    return source.runSummaries({ startDate }, details === "fit");
  }
  return source.runSummaries(queryLimit(request, "count", DEFAULT_BULK_COUNT, MAX_BULK_COUNT), details === "fit");
}

export function healthData(request: Request) {
  return source.dailyHealth(queryLimit(request, "days", 7, MAX_HEALTH_DAYS));
}

export function latestRun() {
  return getMostRecentRun(source);
}

export function runById(activityId: string) {
  if (!/^\d+$/.test(activityId) || /^0+$/.test(activityId))
    throw new HttpError("Activity ID must be a positive integer");
  return source.getRun(activityId);
}

class HttpError extends Error {}

function queryLimit(
  request: Request,
  name: string,
  fallback: number,
  maximum = 200,
): number {
  const value = new URL(request.url).searchParams.get(name);
  if (value === null) return fallback;
  const result = Number(value);
  if (!Number.isInteger(result) || result < 1 || result > maximum) {
    throw new HttpError(`${name} must be an integer between 1 and ${maximum}`);
  }
  return result;
}

function json(status: number, value: unknown): Response {
  return Response.json(value, { status, headers: { "Cache-Control": "no-store" } });
}
