import assert from "node:assert/strict";
import test from "node:test";

import { fetchRuns } from "./services/runs.ts";
import { searchToSelection, selectionToSearch } from "./services/run-types.ts";

test("bulk export preserves its chosen count in the URL and sends it to the API", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    Response.json([{ id: "1" }]),
  );
  for (const count of [1, 125, 200]) {
    const search = selectionToSearch({ kind: "bulk", count });
    assert.deepEqual(search, { view: "bulk", count });
    const selection = searchToSelection(search);
    assert.ok(selection);
    assert.deepEqual(await fetchRuns(selection), { kind: "json", data: [{ id: "1" }] });
  }
  const defaultSelection = searchToSelection({ view: "bulk" });
  assert.ok(defaultSelection);
  await fetchRuns(defaultSelection);
  assert.deepEqual(
    fetch.mock.calls.map(({ arguments: args }) => args[0]),
    [1, 125, 200, 50].map((count) => `/api/runs/bulk?count=${count}`),
  );
});

test("bulk export sends the start date instead of the default count when requested", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json([]));
  const search = selectionToSearch({ kind: "bulk", startDate: "2026-07-13" });
  assert.deepEqual(search, { view: "bulk", startDate: "2026-07-13" });
  const selection = searchToSelection(search);
  assert.ok(selection);
  await fetchRuns(selection);
  assert.equal(fetch.mock.calls[0]?.arguments[0], "/api/runs/bulk?startDate=2026-07-13");
});

test("the FIT option survives URL round-tripping and applies to either bulk filter", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json([]));
  for (const filter of [{ count: 15 }, { startDate: "2026-07-13" }]) {
    const search = selectionToSearch({ kind: "bulk", details: "fit", ...filter });
    assert.deepEqual(search, { view: "bulk", details: "fit", ...filter });
    const selection = searchToSelection(search);
    assert.ok(selection);
    await fetchRuns(selection);
  }
  assert.deepEqual(fetch.mock.calls.map(({ arguments: args }) => args[0]), [
    "/api/runs/bulk?count=15&details=fit",
    "/api/runs/bulk?startDate=2026-07-13&details=fit",
  ]);
});
