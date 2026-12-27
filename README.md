# fit-context

`fit-context` connects to fitness services and turns activity and health data
into compact, AI-friendly reports. Use it through the browser, from the command
line, or as a TypeScript library. Garmin Connect is the first supported source.

It reports run details such as pace, heart rate, power, elevation, training
effect, running dynamics, splits, and laps when Garmin provides them.
It does not call an AI service or assess the quality of a run.

> [!IMPORTANT]
> This is an independent, unofficial project. It is not affiliated with,
> endorsed by, or supported by Garmin. It uses the official Garmin Connect
> Personal API for access to your own data. Run the web app locally; it does
> not authenticate visitors.

## Features

- Responsive, installable web app for local use
- Recent-run list, latest-run report, activity-ID lookup, and bulk summaries (latest 1–200 runs, default 50, or all runs from an inclusive date in the web app)
- Optional FIT laps and kilometre splits in web bulk exports, with pace and average heart rate per segment where recorded. This adds one download per run; without the option, only summaries are fetched.
- Daily heart-rate, HRV, and sleep summaries for up to 90 days
- Markdown and JSON output from the CLI
- Kilometre splits, workout lap times, peak and recovery heart rates, and a
  comparison of both distance halves (pace, heart rate, power and power/HR
  decoupling) from the same FIT file when available
- Reusable TypeScript types, formatters, and source interface
- No Garmin requests in the test suite

## Requirements

- Node.js 24 or newer
- pnpm 11 (the workspace pins `pnpm@11.8.0`)
- A [Garmin Connect Personal API Key](https://connect.garmin.com/app/settings/personalApiToken)

## Quick start

```sh
pnpm install
cp .env.example .env
# Set GARMIN_PERSONAL_API_KEY in .env
pnpm dev
```

Open <http://127.0.0.1:3000>. There is no browser login; the key is read only
by the local server. Do not expose the server on your network or the Internet.

## Standalone CLI package

The publishable [`fit-context` CLI package](packages/cli) provides Garmin
commands for recent activities, individual and latest-run
reports, bulk summaries, and health data. Its README is the authoritative
reference for installation, commands, options, authentication, configuration,
and using the package as a library.

During workspace development, run it with:

```sh
pnpm dev:cli recent
pnpm dev:cli latest
```

The CLI package also exposes the Garmin source, normalized run types, helpers
for finding the latest run, and Markdown and bulk-text formatters:

```ts
import { GarminSource, getMostRecentRun, toMarkdown } from "fit-context";

const source = new GarminSource();
const report = await getMostRecentRun(source);
const health = await source.dailyHealth(7);

process.stdout.write(toMarkdown(report));
```

The source reads `GARMIN_PERSONAL_API_KEY` from the process environment. See the
[CLI package README](packages/cli) for installation and API details. To integrate another provider, implement the
exported `RunSource` interface; the CLI registry is configured in
`packages/cli/src/cli.ts`.

## Configuration

Set `GARMIN_PERSONAL_API_KEY` in the workspace-root `.env` or export it in your
shell. Never prefix it with `VITE_` or commit it. The CLI and web server
exchange the key for an access token and keep it in memory. When the key
expires, generate a new one and restart the web server.

## Development

This repository is a pnpm workspace:

- `packages/cli` contains the publishable npm library and CLI.
- `packages/web` contains the private TanStack Start application.

Common commands:

| Command                   | Description                                              |
| ------------------------- | -------------------------------------------------------- |
| `pnpm dev`                | Build the library, then start the web development server |
| `pnpm dev:web`            | Start only the web development server                    |
| `pnpm dev:cli <args>`    | Run the CLI directly from TypeScript source              |
| `pnpm check`              | Type-check both packages                                 |
| `pnpm test`               | Build the library and run all tests                      |
| `pnpm build`              | Build both packages                                      |
| `pnpm pack:cli --dry-run` | Inspect the npm tarball without publishing               |

Tests use synthetic activity records and do not contact Garmin.

## Architecture

- Shared domain types, formatting, authentication, and Garmin normalization live
  in `packages/cli/src`.
- The CLI is emitted as `packages/cli/dist/cli.js` and published as the
  `fit-context` executable.
- The web app consumes the library through pnpm's `workspace:^` protocol.
- TanStack Start provides the React UI and API routes; Nitro produces the server
  runtime.
- Garmin authentication stays server-side. The web app never exposes Garmin
  tokens to browser JavaScript.

## License

[MIT](LICENSE)
