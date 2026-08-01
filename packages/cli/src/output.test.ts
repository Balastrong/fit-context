import assert from "node:assert/strict";
import test from "node:test";
import { writeOutput } from "./output.ts";

test("writes output without copying by default", async () => {
  const written: string[] = [];
  const copied: string[] = [];

  await writeOutput("report\n", false, {
    write: (output) => written.push(output),
    copy: async (output) => {
      copied.push(output);
    },
  });

  assert.deepEqual(written, ["report\n"]);
  assert.deepEqual(copied, []);
});

test("copies the exact output and writes a confirmation when requested", async () => {
  const written: string[] = [];
  const copied: string[] = [];

  await writeOutput("report\n", true, {
    write: (output) => written.push(output),
    copy: async (output) => {
      copied.push(output);
    },
  });

  assert.deepEqual(written, ["report\n", "Output copied to clipboard.\n"]);
  assert.deepEqual(copied, ["report\n"]);
});

test("places the confirmation on a new line", async () => {
  const written: string[] = [];

  await writeOutput("report", true, {
    write: (output) => written.push(output),
    copy: async () => {},
  });

  assert.deepEqual(written, ["report", "\nOutput copied to clipboard.\n"]);
});
