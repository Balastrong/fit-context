import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { GarminSource } from "./sources/garmin/garmin-source.ts";

test("fetches and normalizes daily heart rate, HRV, and sleep data", async () => {
  const directory = await mkdtemp(join(tmpdir(), "fit-context-health-"));
  const tokenFile = join(directory, "tokens.json");
  await writeFile(tokenFile, JSON.stringify(validTokens()));
  const requests: URL[] = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input) => {
    const url = new URL(String(input));
    requests.push(url);
    if (url.pathname === "/userprofile-service/socialProfile") {
      return Response.json({ displayName: "Runner Name" });
    }
    if (url.pathname.includes("dailyHeartRate")) {
      return Response.json({
        restingHeartRate: 48,
        minHeartRate: 44,
        maxHeartRate: 142,
        heartRateValues: [
          [1, 50],
          [2, null],
          [3, 70],
        ],
      });
    }
    if (url.pathname.startsWith("/hrv-service/hrv/")) {
      return Response.json({
        hrvSummary: {
          lastNightAvg: 52,
          lastNight5MinHigh: 78,
          weeklyAvg: 49,
          status: "BALANCED",
        },
      });
    }
    if (url.pathname.includes("dailySleepData")) {
      return Response.json({
        dailySleepDTO: {
          sleepTimeSeconds: 27_000,
          deepSleepSeconds: 5_400,
          lightSleepSeconds: 14_400,
          remSleepSeconds: 7_200,
          awakeSleepSeconds: 600,
          sleepStartTimestampGMT: Date.parse("2026-07-23T21:30:00Z"),
          sleepEndTimestampGMT: Date.parse("2026-07-24T05:10:00Z"),
          sleepScores: { overall: { value: 86 } },
        },
      });
    }
    return new Response(null, { status: 404 });
  };

  try {
    const health = await new GarminSource(tokenFile).dailyHealth(
      2,
      "2026-07-24",
    );
    assert.deepEqual(health, [
      {
        date: "2026-07-24",
        heartRate: {
          restingBpm: 48,
          minimumBpm: 44,
          maximumBpm: 142,
          averageBpm: 60,
          sampleCount: 2,
        },
        hrv: {
          overnightAverageMs: 52,
          fiveMinuteHighMs: 78,
          weeklyAverageMs: 49,
          status: "BALANCED",
        },
        sleep: {
          totalSeconds: 27_000,
          deepSeconds: 5_400,
          lightSeconds: 14_400,
          remSeconds: 7_200,
          awakeSeconds: 600,
          score: 86,
          start: "2026-07-23T21:30:00.000Z",
          end: "2026-07-24T05:10:00.000Z",
        },
      },
      {
        date: "2026-07-23",
        heartRate: {
          restingBpm: 48,
          minimumBpm: 44,
          maximumBpm: 142,
          averageBpm: 60,
          sampleCount: 2,
        },
        hrv: {
          overnightAverageMs: 52,
          fiveMinuteHighMs: 78,
          weeklyAverageMs: 49,
          status: "BALANCED",
        },
        sleep: {
          totalSeconds: 27_000,
          deepSeconds: 5_400,
          lightSeconds: 14_400,
          remSeconds: 7_200,
          awakeSeconds: 600,
          score: 86,
          start: "2026-07-23T21:30:00.000Z",
          end: "2026-07-24T05:10:00.000Z",
        },
      },
    ]);
    assert.equal(
      requests.filter(
        (url) => url.pathname === "/userprofile-service/socialProfile",
      ).length,
      1,
    );
    assert.equal(requests.length, 7);
    assert.ok(
      requests.some(
        (url) =>
          url.pathname.endsWith("/dailyHeartRate/Runner%20Name") &&
          url.searchParams.get("date") === "2026-07-23",
      ),
    );
  } finally {
    globalThis.fetch = originalFetch;
    await rm(directory, { recursive: true, force: true });
  }
});

test("validates health ranges before making requests", async () => {
  const source = new GarminSource("unused.json");
  await assert.rejects(() => source.dailyHealth(0), /between 1 and 90/);
  await assert.rejects(
    () => source.dailyHealth(7, "2026-02-30"),
    /YYYY-MM-DD/,
  );
});

function validTokens() {
  const payload = Buffer.from(
    JSON.stringify({
      exp: Math.floor(Date.now() / 1000) + 3600,
      client_id: "client",
    }),
  ).toString("base64url");
  return {
    di_token: `header.${payload}.signature`,
    di_refresh_token: "refresh",
    di_client_id: "client",
  };
}
