#!/usr/bin/env node
import "dotenv/config";

import { Command } from "commander";
import { readFileSync } from "node:fs";
import {
  GarminSource,
  MAX_HEALTH_DAYS,
  getMostRecentRun,
  toBulkText,
  toHealthMarkdown,
  toMarkdown,
} from "./index.ts";

import { SourceRegistry } from "./source-registry.ts";
import { writeOutput } from "./output.ts";

interface OutputOptions {
  clipboard?: boolean;
}

const registry = new SourceRegistry().register(new GarminSource());
const packageVersion = readPackageVersion();
const program = new Command()
  .name("fit-context")
  .description("Export fitness data from a configured source")
  .version(packageVersion)
  .option("--source <source>", "activity source", "garmin")
  .action(() => program.outputHelp());

program
  .command("recent")
  .description("List recent runs and their activity IDs")
  .option("--limit <number>", "number of runs", parsePositiveInteger, 10)
  .option("-c, --clipboard", "copy output to the clipboard")
  .action(async (options: { limit: number } & OutputOptions) => {
    const source = selectedSource();
    const output = (await source.recentRuns(options.limit))
      .map((run) =>
        [
          run.id,
          run.start?.slice(0, 10) ?? "",
          run.name,
          `${run.distanceKm ?? 0} km`,
        ].join("  "),
      )
      .join("\n");
    await writeOutput(output ? `${output}\n` : "", Boolean(options.clipboard));
  });

program
  .command("bulk")
  .description("Print compact AI-friendly summaries for recent runs")
  .argument("[count]", "number of runs", parsePositiveInteger, 50)
  .option("-c, --clipboard", "copy output to the clipboard")
  .action(async (count: number, options: OutputOptions) => {
    const source = selectedSource();
    if (!(source instanceof GarminSource)) {
      throw new Error(`Source '${source.id}' does not support bulk summaries`);
    }
    await writeOutput(
      toBulkText(await source.runSummaries(count)),
      Boolean(options.clipboard),
    );
  });

program
  .command("health")
  .description("Print daily heart rate, HRV, and sleep summaries")
  .argument("[days]", "number of days", parseHealthDays, 7)
  .option("--end <date>", "last date to include (YYYY-MM-DD)")
  .option("--format <format>", "markdown or json", "markdown")
  .option("-c, --clipboard", "copy output to the clipboard")
  .action(
    async (
      days: number,
      options: { end?: string; format: string } & OutputOptions,
    ) => {
      validateFormat(options.format);
      const source = selectedSource();
      if (!(source instanceof GarminSource)) {
        throw new Error(`Source '${source.id}' does not support health data`);
      }
      const health = await source.dailyHealth(days, options.end);
      await writeOutput(
        options.format === "json"
          ? `${JSON.stringify(health, null, 2)}\n`
          : toHealthMarkdown(health),
        Boolean(options.clipboard),
      );
    },
  );

program
  .command("show")
  .description("Retrieve and format one run")
  .argument("<activity-id>", "source activity ID")
  .option("--format <format>", "markdown or json", "markdown")
  .option("-c, --clipboard", "copy output to the clipboard")
  .action(
    async (activityId: string, options: { format: string } & OutputOptions) => {
      validateFormat(options.format);
      await writeReport(
        await selectedSource().getRun(activityId),
        options.format,
        Boolean(options.clipboard),
      );
    },
  );

program
  .command("latest")
  .description("Retrieve and format the most recent run")
  .option("--format <format>", "markdown or json", "markdown")
  .option("-c, --clipboard", "copy output to the clipboard")
  .action(async (options: { format: string } & OutputOptions) => {
    validateFormat(options.format);
    await writeReport(
      await getMostRecentRun(selectedSource()),
      options.format,
      Boolean(options.clipboard),
    );
  });

program.parseAsync().catch((error: unknown) => {
  console.error(
    `error: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
});

function readPackageVersion(): string {
  const manifest = JSON.parse(
    readFileSync(new URL("../package.json", import.meta.url), "utf8"),
  ) as { version?: unknown };
  if (typeof manifest.version !== "string" || !manifest.version) {
    throw new Error("Package manifest does not contain a valid version");
  }
  return manifest.version;
}

function selectedSource() {
  return registry.get(program.opts<{ source: string }>().source);
}

function parsePositiveInteger(value: string): number {
  const result = Number.parseInt(value, 10);
  if (!Number.isInteger(result) || result <= 0)
    throw new Error("Limit must be a positive integer");
  return result;
}

function parseHealthDays(value: string): number {
  const result = parsePositiveInteger(value);
  if (result > MAX_HEALTH_DAYS) throw new Error(`Health days must be at most ${MAX_HEALTH_DAYS}`);
  return result;
}

function validateFormat(format: string): void {
  if (!new Set(["markdown", "json"]).has(format)) {
    throw new Error("Format must be 'markdown' or 'json'");
  }
}

async function writeReport(
  report: Awaited<ReturnType<typeof getMostRecentRun>>,
  format: string,
  copyToClipboard: boolean,
): Promise<void> {
  await writeOutput(
    format === "json"
      ? `${JSON.stringify(report, null, 2)}\n`
      : toMarkdown(report),
    copyToClipboard,
  );
}
