import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";

const cliPath = fileURLToPath(new URL("./cli.ts", import.meta.url));

test("prints help and exits successfully when no command is provided", () => {
  const result = spawnSync(process.execPath, [cliPath], {
    encoding: "utf8",
  });

  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, "");
  assert.match(result.stdout, /^Usage: fit-context \[options\] \[command\]/);
  assert.match(result.stdout, /bulk \[options\] \[count\]/);
  assert.match(result.stdout, /health \[options\] \[days\]/);
});

test("prints the version from package.json", () => {
  const manifest = JSON.parse(
    readFileSync(new URL("../package.json", import.meta.url), "utf8"),
  ) as { version: string };
  const result = spawnSync(process.execPath, [cliPath, "--version"], {
    encoding: "utf8",
  });

  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, "");
  assert.equal(result.stdout, `${manifest.version}\n`);
});

for (const command of ["recent", "bulk", "health", "show", "latest"]) {
  test(`${command} exposes the clipboard option`, () => {
    const result = spawnSync(process.execPath, [cliPath, command, "--help"], {
      encoding: "utf8",
    });

    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stderr, "");
    assert.match(
      result.stdout,
      /-c, --clipboard\s+copy output to the clipboard/,
    );
  });
}
