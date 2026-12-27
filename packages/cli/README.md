# fit-context CLI

`fit-context` is a standalone command-line tool and ES module for retrieving
Garmin Connect activity and health data as compact, AI-friendly Markdown or
JSON. Garmin is currently the only supported source.

For the local web app and workspace development, see the
[repository README](../../README.md).

> [!IMPORTANT]
> This is an independent, unofficial project. It is not affiliated with,
> endorsed by, or supported by Garmin. It uses the official Garmin Connect
> Personal API for access to your own data.

## Requirements

- Node.js 24 or newer
- A [Garmin Connect Personal API Key](https://connect.garmin.com/app/settings/personalApiToken)

## Install

Install the command globally:

```sh
npm install --global fit-context
```

Set `GARMIN_PERSONAL_API_KEY` in your environment or local `.env`, then retrieve a run:

```sh
fit-context latest
```

You can also run it without a global installation:

```sh
npx fit-context recent
```

## Commands

| Command              | Purpose                                                 | Useful options                            |
| -------------------- | ------------------------------------------------------- | ----------------------------------------- |
| `recent`             | List recent runs and their activity IDs                 | `--limit <number>`, `-c`                  |
| `latest`             | Print the most recent run                               | `--format markdown\|json`, `-c`           |
| `show <activity-id>` | Print one run by Garmin activity ID                     | `--format markdown\|json`, `-c`           |
| `bulk [count]`       | Print compact summaries for several runs                | Default count: `50`, `-c`                 |
| `health [days]`      | Print daily heart rate, HRV, and sleep                  | `--end YYYY-MM-DD`, `--format json`, `-c` |

Garmin is currently the only activity source. Global options must precede the
command:

```sh
fit-context --source garmin recent
```

Run `fit-context --help` or `fit-context <command> --help` for the complete option
reference.

### Output and reports

`latest` and `show` support Markdown (the default) and JSON output. `bulk`
produces compact Markdown summaries designed for comparing multiple activities.
When the original FIT file is available, `latest` and `show` include kilometre
splits, distinct recorded laps and an equal-distance comparison of pace, heart
rate and power. Power/HR decoupling measures the percentage drop in watts per
beat between halves; interpret it only for steady efforts. Recovery HR change
is end minus start when both lap boundaries have samples. Zone times are shown
only if supplied by the activity itself. No extra Garmin requests are made.
`health` reports daily heart rate, HRV, and sleep data; omit its optional day
count to use the command default. Add `-c` or `--clipboard` to any output command
(`recent`, `latest`, `show`, `bulk`, or `health`) to also copy its exact output
to the system clipboard. After a successful copy, the CLI prints a confirmation
line that is not included in the clipboard contents.

## Authentication and configuration

Create a key in [Garmin Connect Web](https://connect.garmin.com/app/settings/personalApiToken).
Set `GARMIN_PERSONAL_API_KEY` in the environment or in a `.env` file in the
directory from which you run the CLI. Keep that file out of version control.
The CLI exchanges the key for an access token in memory; no token files or
Garmin password are needed. Generate a new key when the old one expires.

## Features

- Authentication using the official Garmin Connect Personal API
- Recent activity lookup and activity-ID discovery
- Detailed latest-run and activity-ID reports in Markdown or JSON
- Compact multi-run summaries and daily health reports
- Reusable TypeScript source, normalized types, and formatters

## Library

Install the package in an application:

```sh
npm install fit-context
```

The package exports the Garmin source, normalized run types, helpers for finding
the latest run, and report formatters:

```ts
import { GarminSource, getMostRecentRun, toMarkdown } from "fit-context";

const source = new GarminSource();
const report = await getMostRecentRun(source);

process.stdout.write(toMarkdown(report));
```

`GarminSource` reads `process.env.GARMIN_PERSONAL_API_KEY` by default. To use
your own secret store, pass the key string to its constructor.

## Privacy

The CLI communicates with Garmin Connect to authenticate and retrieve account
activity or health data. It does not call an AI service. Review the source and
the MIT license before using it with an account containing sensitive health
information.
