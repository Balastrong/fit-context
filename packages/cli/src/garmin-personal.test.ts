import assert from "node:assert/strict";
import test from "node:test";

import { Encoder, Profile } from "@garmin/fitsdk";
import { zipSync } from "fflate";

import { toMarkdown } from "./format.ts";
import { GarminSource } from "./sources/garmin/garmin-source.ts";

const apiHost = "https://personal.connectapi.garmin.com";
const tokenPath = "/personalapitoken-service/personal-api/personal-api-key/token";
const jwt = (signature: string) =>
  `header.${Buffer.from(JSON.stringify({ exp: Date.now() / 1000 + 3600 })).toString("base64url")}.${signature}`;

test("exchanges the key once per token and retries concurrent 401 responses with a new token", async (t) => {
  const first = jwt("first");
  const second = jwt("second");
  let exchanges = 0;
  t.mock.method(globalThis, "fetch", async (input: string, init?: RequestInit) => {
    const url = new URL(input);
    const headers = new Headers(init?.headers);
    assert.equal(url.origin, apiHost);
    if (url.pathname === tokenPath) {
      assert.equal(init?.method, "POST");
      assert.equal(headers.get("authorization"), "ApiKey test-key");
      return new Response(++exchanges === 1 ? first : second);
    }
    if (headers.get("authorization") === `Bearer ${first}`) {
      return new Response(null, { status: 401 });
    }
    assert.equal(headers.get("authorization"), `Bearer ${second}`);
    return Response.json([]);
  });

  const source = new GarminSource(" test-key ");
  await Promise.all([source.recentRuns(1), source.runSummaries(1)]);
  await source.recentRuns(1);
  assert.equal(exchanges, 2);
});

test("retries rate-limited Garmin requests", async (t) => {
  let requests = 0;
  t.mock.method(globalThis, "fetch", async (input: string) => {
    const { pathname } = new URL(input);
    if (pathname === tokenPath) return new Response(jwt("token"));
    requests++;
    if (requests === 1) {
      return new Response(null, {
        status: 429,
        headers: { "Retry-After": "0" },
      });
    }
    return Response.json([]);
  });

  await new GarminSource("test-key").recentRuns(1);
  assert.equal(requests, 2);
});

test("reports a missing API key without making requests", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch");
  await assert.rejects(() => new GarminSource("").recentRuns(1), /GARMIN_PERSONAL_API_KEY/);
  assert.equal(fetch.mock.callCount(), 0);
});

test("downloads the original FIT and derives workout laps and kilometre splits excluding pauses", async (t) => {
  const encoder = new Encoder();
  const mesg = Profile.MesgNum;
  const time = (seconds: number) => new Date(Date.UTC(2026, 6, 24) + seconds * 1000);
  encoder.writeMesg({ mesgNum: mesg.EVENT, timestamp: time(0), event: "timer", eventType: "start" });
  encoder.writeMesg({ mesgNum: mesg.RECORD, timestamp: time(0), distance: 0, heartRate: 140 });
  encoder.writeMesg({ mesgNum: mesg.RECORD, timestamp: time(270), distance: 900, heartRate: 140 });
  encoder.writeMesg({ mesgNum: mesg.EVENT, timestamp: time(270), event: "timer", eventType: "stopAll" });
  encoder.writeMesg({ mesgNum: mesg.EVENT, timestamp: time(330), event: "timer", eventType: "start" });
  encoder.writeMesg({ mesgNum: mesg.RECORD, timestamp: time(390), distance: 1100, heartRate: 140 });
  encoder.writeMesg({ mesgNum: mesg.LAP, totalDistance: 900, totalTimerTime: 270, intensity: "active", avgCadence: 86 });
  encoder.writeMesg({ mesgNum: mesg.RECORD, timestamp: time(330), heartRate: 165 });
  encoder.writeMesg({ mesgNum: mesg.LAP, startTime: time(330), timestamp: time(390), maxHeartRate: 165, totalDistance: 200, totalTimerTime: 60, intensity: "recovery" });
  const archive = zipSync({ "activity.fit": encoder.close() });

  const paths: string[] = [];
  t.mock.method(globalThis, "fetch", async (input: string, init?: RequestInit) => {
    const { pathname } = new URL(input);
    paths.push(pathname);
    if (pathname === tokenPath) return new Response(jwt("token"));
    if (pathname === "/activity-service/activity/42") {
      return Response.json({ activityId: 42, activityTypeDTO: { typeKey: "trail_running" }, summaryDTO: { distance: 1100, duration: 330, hrTimeInZone_2: 301.2 } });
    }
    assert.equal(pathname, "/download-service/files/activity/42");
    assert.match(new Headers(init?.headers).get("accept") ?? "", /application\/zip/);
    return new Response(archive.buffer as ArrayBuffer);
  });

  const report = await new GarminSource("test-key").getRun("42");
  assert.deepEqual(paths, [tokenPath, "/activity-service/activity/42", "/download-service/files/activity/42"]);
  assert.equal(report.run.distanceKm, 1.1);
  assert.deepEqual(report.splitsPerKm, [
    { km: 1, pacePerKm: "5:00", averageHeartRateBpm: 140 },
    { km: 1.1, pacePerKm: "5:00", averageHeartRateBpm: 140 },
  ]);
  assert.deepEqual(report.recordedLaps, [
    { lap: 1, type: "active", distanceKm: 0.9, time: "4:30", pacePerKm: "5:00", averageCadenceSpm: 172 },
    { lap: 2, type: "recovery", distanceKm: 0.2, time: "1:00", pacePerKm: "5:00", maxHeartRateBpm: 165, recoveryHeartRateChangeBpm: -25 },
  ]);
  const markdown = toMarkdown(report);
  assert.match(markdown, /Sport: trail running/);
  assert.match(markdown, /HR zones: Z2 5:01/);
  assert.match(markdown, /Second half: 5:00\/km, 140 bpm/);
  assert.doesNotMatch(markdown, /decoupling/);
  assert.match(markdown, /recovery \| 0.2 km \| 5:00 \| 1:00 \| — \| — \| 165 bpm \| -25 bpm/);
});

test("bulk FIT mode exports pace and heart rate by kilometre without changing the fast path", async (t) => {
  const encoder = new Encoder();
  const mesg = Profile.MesgNum;
  for (const [seconds, distance, heartRate] of [[0, 0, 120], [300, 1000, 140], [660, 2000, 180]] as const) {
    encoder.writeMesg({
      mesgNum: mesg.RECORD,
      timestamp: new Date(Date.UTC(2026, 6, 24) + seconds * 1000),
      distance,
      heartRate,
    });
  }
  encoder.writeMesg({ mesgNum: mesg.LAP, totalDistance: 1000, totalTimerTime: 300, avgHeartRate: 130 });
  encoder.writeMesg({ mesgNum: mesg.LAP, totalDistance: 1000, totalTimerTime: 360, avgHeartRate: 160 });
  const archive = zipSync({ "activity.fit": encoder.close() });
  const downloads: string[] = [];

  t.mock.method(globalThis, "fetch", async (input: string) => {
    const { pathname } = new URL(input);
    if (pathname === tokenPath) return new Response(jwt("token"));
    if (pathname === "/activitylist-service/activities/search/activities") {
      return Response.json([42, 43].map((activityId) => (
        { activityId, activityType: { typeKey: "running" }, distance: 2000 }
      )));
    }
    assert.match(pathname, /^\/download-service\/files\/activity\/4[23]$/);
    downloads.push(pathname);
    return pathname.endsWith("/42")
      ? new Response(archive.buffer as ArrayBuffer)
      : new Response(null, { status: 404 });
  });

  const source = new GarminSource("test-key");
  assert.ok((await source.runSummaries(2)).every((run) => run.fit === undefined));
  assert.deepEqual(downloads, []);

  const [first, second] = await source.runSummaries(2, true);
  assert.equal(first?.id, "42");
  assert.deepEqual(first?.fit, {
    status: "available",
    splitsPerKm: [
      { km: 1, pacePerKm: "5:00", averageHeartRateBpm: 130 },
      { km: 2, pacePerKm: "6:00", averageHeartRateBpm: 160 },
    ],
    recordedLaps: [
      { lap: 1, distanceKm: 1, time: "5:00", pacePerKm: "5:00", averageHeartRateBpm: 130 },
      { lap: 2, distanceKm: 1, time: "6:00", pacePerKm: "6:00", averageHeartRateBpm: 160 },
    ],
  });
  assert.equal(second?.id, "43");
  assert.deepEqual(second?.fit, { status: "unavailable" });
  assert.equal(downloads.length, 2);
});
