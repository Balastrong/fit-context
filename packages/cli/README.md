# fit-context CLI

`fit-context` is a standalone command-line tool and ES module for retrieving
Garmin Connect activity and health data as compact, AI-friendly Markdown or
JSON. Garmin is currently the only supported source.

For the web app, workspace development, configuration shared with the browser,
and deployment, see the [repository README](../../README.md).

> [!IMPORTANT]
> This is an independent, unofficial project. It is not affiliated with,
> endorsed by, or supported by Garmin. It uses private, undocumented Garmin
> Connect endpoints that may change or stop working without notice.

## Requirements

- Node.js 24 or newer
- A Garmin Connect account

## Install

Install the command globally:

```sh
npm install --global fit-context
```

Then authenticate and retrieve a run:

```sh
fit-context login
fit-context latest
```

You can also run it without a global installation:

```sh
npx fit-context login
npx fit-context recent
```

## Commands

| Command              | Purpose                                                 | Useful options                            |
| -------------------- | ------------------------------------------------------- | ----------------------------------------- |
| `login`              | Authenticate with Garmin and save a refreshable session | `--email <email>`                         |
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
`health` reports daily heart rate, HRV, and sleep data; omit its optional day
count to use the command default. Add `-c` or `--clipboard` to any output command
(`recent`, `latest`, `show`, `bulk`, or `health`) to also copy its exact output
to the system clipboard. After a successful copy, the CLI prints a confirmation
line that is not included in the clipboard contents.

## Authentication and configuration

The password is read from an interactive prompt and is never written to disk.
The CLI stores its refreshable Garmin session with owner-only permissions at:

```text
~/.config/fit-context/garmin/garmin_tokens.json
```

Set `GARMIN_TOKEN_FILE` to use another location:

```sh
GARMIN_TOKEN_FILE=/path/to/garmin_tokens.json fit-context recent
```

The variable can also be placed in a `.env` file in the directory from which
the CLI is run.

If a session expires or Garmin rejects it, authenticate again:

```sh
fit-context login
```

## Features

- Interactive Garmin login with MFA support
- Refreshable, owner-only local session storage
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

`GarminSource` uses the same token file as the CLI. Pass a token-file path or a
custom `GarminTokenStore` to its constructor to use different storage.

## Privacy

The CLI communicates with Garmin Connect to authenticate and retrieve account
activity or health data. It does not call an AI service. Review the source and
the MIT license before using it with an account containing sensitive health
information.
