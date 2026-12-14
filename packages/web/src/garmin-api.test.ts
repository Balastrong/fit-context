import assert from "node:assert/strict";
import test from "node:test";

import { apiResponse, bulkRuns } from "./services/garmin-api.server.ts";

test("the personal data API refuses non-local and cross-origin requests", async () => {
  for (const request of [
    new Request("http://fit-context.example/api/health"),
    new Request("http://127.0.0.1:3000/api/health", { headers: { "Sec-Fetch-Site": "same-site" } }),
  ]) {
    const response = await apiResponse(request, async () => assert.fail("Garmin handler ran"));
    assert.equal(response.status, 403);
    assert.equal(response.headers.get("cache-control"), "no-store");
  }
});

test("the local API reports missing configuration without contacting Garmin", async () => {
  const previous = process.env.GARMIN_PERSONAL_API_KEY;
  delete process.env.GARMIN_PERSONAL_API_KEY;
  try {
    const response = await apiResponse(
      new Request("http://127.0.0.1:3000/api/health"),
      async () => assert.fail("Garmin handler ran"),
    );
    assert.equal(response.status, 503);
    assert.match((await response.json()).error, /GARMIN_PERSONAL_API_KEY/);
  } finally {
    if (previous !== undefined) process.env.GARMIN_PERSONAL_API_KEY = previous;
  }
});

test("the bulk API rejects invalid dates and requests with both filters", () => {
  const url = "http://127.0.0.1:3000/api/runs/bulk";
  assert.throws(() => bulkRuns(new Request(`${url}?startDate=2026-02-30`)), /valid YYYY-MM-DD/);
  assert.throws(() => bulkRuns(new Request(`${url}?startDate=2026-07-13&count=50`)), /either a count or a start date/);
});
