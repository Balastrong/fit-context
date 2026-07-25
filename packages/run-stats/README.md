# run-stats

`run-stats` retrieves Garmin Connect running data and turns it into compact,
readable Markdown or JSON reports. It can be used as a command-line tool or as
an ES module.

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
npm install --global run-stats
```

Then authenticate and retrieve a run:

```sh
run-stats login
run-stats latest
```

You can also run it without a global installation:

```sh
npx run-stats login
npx run-stats recent
```

## Commands

| Command | Purpose | Useful options |
| --- | --- | --- |
| `login` | Authenticate with Garmin and save a refreshable session | `--email <email>` |
| `recent` | List recent runs and their activity IDs | `--limit <number>` |
| `latest` | Print the most recent run | `--format markdown\|json` |
| `show <activity-id>` | Print one run by Garmin activity ID | `--format markdown\|json` |
| `bulk [count]` | Print compact summaries for several runs | Default count: `50` |
| `health [days]` | Print daily heart rate, HRV, and sleep | `--end YYYY-MM-DD`, `--format json` |

Garmin is currently the only activity source. Global options must precede the
command:

```sh
run-stats --source garmin recent
```

Run `run-stats --help` or `run-stats <command> --help` for the complete option
reference.

## Authentication and configuration

The password is read from an interactive prompt and is never written to disk.
The CLI stores its refreshable Garmin session with owner-only permissions at:

```text
~/.config/run-stats/garmin/garmin_tokens.json
```

Set `GARMIN_TOKEN_FILE` to use another location:

```sh
GARMIN_TOKEN_FILE=/path/to/garmin_tokens.json run-stats recent
```

The variable can also be placed in a `.env` file in the directory from which
the CLI is run.

If a session expires or Garmin rejects it, authenticate again:

```sh
run-stats login
```

## Library

Install the package in an application:

```sh
npm install run-stats
```

The package exports the Garmin source, normalized run types, helpers for finding
the latest run, and report formatters:

```ts
import { GarminSource, getMostRecentRun, toMarkdown } from "run-stats";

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
