# fit-context

`fit-context` connects to fitness services and turns activity and health data
into compact, AI-friendly reports. Use it through the browser, from the command
line, or as a TypeScript library. Garmin Connect is the first supported source.

It reports run details such as pace, heart rate, power, elevation, training
effect, running dynamics, weather, splits, and laps when Garmin provides them.
It does not call an AI service or assess the quality of a run.

> [!IMPORTANT]
> This is an independent, unofficial project. It is not affiliated with,
> endorsed by, or supported by Garmin. The integration uses private,
> undocumented Garmin Connect endpoints that may change or stop working without
> notice.

## Features

- Responsive, installable web app with Garmin login and MFA support
- Recent-run list, latest-run report, activity-ID lookup, and bulk summaries
- Daily heart-rate, HRV, and sleep summaries for up to 90 days
- Markdown and JSON output from the CLI
- Refreshable sessions for both the CLI and browser
- Reusable TypeScript types, formatters, and source interface
- No Garmin requests in the test suite

## Requirements

- Node.js 24 or newer
- pnpm 11 (the workspace pins `pnpm@11.8.0`)
- A Garmin Connect account

## Quick start

```sh
pnpm install
pnpm dev
```

Open <http://localhost:3000> and sign in with Garmin. Vite listens on all
interfaces, so you can also test from another device at
`http://YOUR-COMPUTER-IP:3000`.

The browser session is encrypted into a 30-day `HttpOnly`, `SameSite=Strict`
cookie. It is independent of the CLI session described below.

## Standalone CLI package

The publishable [`fit-context` CLI package](packages/cli) provides Garmin
authentication plus commands for recent activities, individual and latest-run
reports, bulk summaries, and health data. Its README is the authoritative
reference for installation, commands, options, authentication, configuration,
and using the package as a library.

During workspace development, run it with:

```sh
pnpm dev:cli -- login
pnpm dev:cli -- recent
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

It shares the CLI session store. See the [CLI package README](packages/cli) for
installation and API details. To integrate another provider, implement the
exported `RunSource` interface; the CLI registry is configured in
`packages/cli/src/cli.ts`.

## Configuration

| Variable             | Used by         | Description                                                                               |
| -------------------- | --------------- | ----------------------------------------------------------------------------------------- |
| `GARMIN_TOKEN_FILE`  | CLI and library | Overrides the default Garmin token-file path                                              |
| `WEB_SESSION_SECRET` | Web app         | Encrypts browser sessions; required in production and must contain at least 32 characters |
| `NITRO_PRESET`       | Web build       | Selects a Nitro deployment target                                                         |

In development, the web app generates an ephemeral session secret if
`WEB_SESSION_SECRET` is absent; restarting the server then logs out browser
sessions.

## Development

This repository is a pnpm workspace:

- `packages/cli` contains the publishable npm library and CLI.
- `packages/web` contains the private TanStack Start application.

Common commands:

| Command                   | Description                                              |
| ------------------------- | -------------------------------------------------------- |
| `pnpm dev`                | Build the library, then start the web development server |
| `pnpm dev:web`            | Start only the web development server                    |
| `pnpm dev:cli -- <args>`  | Run the CLI directly from TypeScript source              |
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

## Deployment

Build and start the production web server:

```sh
pnpm build
WEB_SESSION_SECRET="$(openssl rand -base64 32)" pnpm start
```

Keep `WEB_SESSION_SECRET` stable between deployments; changing it invalidates
all browser sessions. Production cookies are marked `Secure`, so serve the app
over HTTPS.

TanStack Start uses Nitro for provider-neutral deployment. Select a different
preset at build time when needed:

```sh
NITRO_PRESET=vercel pnpm build
NITRO_PRESET=netlify pnpm build
NITRO_PRESET=cloudflare-module pnpm build
```

The built-in login limiter is process-local and applies both per-account and
global limits without trusting client-supplied forwarding headers. For a public,
multi-instance deployment, add distributed rate limiting at the provider,
reverse proxy, or WAF.

## License

[MIT](LICENSE)
