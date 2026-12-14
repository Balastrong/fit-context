import assert from "node:assert/strict";
import test from "node:test";

import { GarminSource } from "./sources/garmin/garmin-source.ts";

test("fetches run summaries in pages of at most 100", async () => {
  const requests: URL[] = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input) => {
    const url = new URL(String(input));
    if (url.pathname.endsWith("/personal-api-key/token"))
      return new Response(`header.${Buffer.from('{"exp":4102444800}').toString("base64url")}.signature`);
    requests.push(url);
    const start = Number(url.searchParams.get("start"));
    const limit = Number(url.searchParams.get("limit"));
    return Response.json(Array.from({ length: limit }, (_, index) => activity(start + index + 1)));
  };

  try {
    const runs = await new GarminSource("test-key").runSummaries(101);
    assert.equal(runs.length, 101);
    assert.deepEqual(requests.map((url) => url.searchParams.get("start")), ["0", "100"]);
    assert.deepEqual(requests.map((url) => url.searchParams.get("limit")), ["100", "1"]);
    assert.ok(requests.every((url) => url.searchParams.get("activityType") === "running"));
    assert.ok(requests.every((url) => url.searchParams.get("excludeChildren") === "false"));
    assert.deepEqual(runs[0], {
      id: "1",
      name: "Run 1",
      start: "2026-07-13T08:00:00.0",
      location: "Rome",
      distanceKm: 10,
      movingSeconds: 3000,
      elapsedSeconds: 3030,
      averageHeartRateBpm: 150,
      maxHeartRateBpm: 170,
      averageCadenceSpm: 174,
      caloriesKcal: 600,
      averagePowerW: 250,
      maxPowerW: 310,
      elevationGainM: 80,
      elevationLossM: 75,
      aerobicEffect: 3.4,
      anaerobicEffect: 0.5,
      workoutPhases: [
        { type: "active", count: 5, durationSeconds: 1800, distanceKm: 6.09 },
        { type: "recovery", count: 4, durationSeconds: 480, distanceKm: 1.35 },
      ],
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("exports every page from the selected date, even beyond the web count limit", async (t) => {
  const offsets: number[] = [];
  t.mock.method(globalThis, "fetch", async (input: string) => {
    const url = new URL(input);
    if (url.pathname.endsWith("/personal-api-key/token"))
      return new Response(`header.${Buffer.from('{"exp":4102444800}').toString("base64url")}.signature`);
    const start = Number(url.searchParams.get("start"));
    offsets.push(start);
    assert.equal(url.searchParams.get("startDate"), "2026-07-13");
    assert.equal(url.searchParams.get("limit"), "100");
    return Response.json(Array.from(
      { length: Math.min(100, 203 - start) },
      (_, index) => activity(start + index + 1),
    ));
  });

  const source = new GarminSource("test-key");
  await assert.rejects(() => source.runSummaries({ startDate: "2026-02-30" }), /valid calendar date/);
  const runs = await source.runSummaries({ startDate: "2026-07-13" });
  assert.deepEqual(offsets, [0, 100, 200]);
  assert.equal(runs.length, 203);
  assert.equal(runs.at(-1)?.id, "203");
});

function activity(activityId: number) {
  return {
    activityId,
    activityName: `Run ${activityId}`,
    activityType: { typeKey: "running" },
    startTimeLocal: "2026-07-13T08:00:00.0",
    locationName: "Rome",
    distance: 10000,
    movingDuration: 3000,
    elapsedDuration: 3030,
    averageHR: 149.6,
    maxHR: 170.2,
    averageRunningCadenceInStepsPerMinute: 173.6,
    calories: 600.2,
    averagePower: 249.6,
    maxPower: 310.2,
    elevationGain: 80.2,
    elevationLoss: 74.6,
    aerobicTrainingEffect: 3.4,
    anaerobicTrainingEffect: 0.5,
    splitSummaries: [
      {
        noOfSplits: 4,
        duration: 480,
        splitType: "INTERVAL_RECOVERY",
        distance: 1352.94,
      },
      {
        noOfSplits: 2,
        duration: 3831.6,
        splitType: "RWD_RUN",
        distance: 12082.73,
      },
      {
        noOfSplits: 5,
        duration: 1800,
        splitType: "INTERVAL_ACTIVE",
        distance: 6088.81,
      },
    ],
  };
}
