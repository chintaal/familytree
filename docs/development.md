# Development

## Setup

Use Node 24 or 26 (Node 24 is selected by `.node-version`) and pnpm 11.5.2:

```sh
npm install --global pnpm@11.5.2
pnpm install --frozen-lockfile
pnpm dev
```

Dependencies are locked in `pnpm-lock.yaml`; do not add npm/yarn/bun lockfiles.
Only esbuild's installation script is allowed by `pnpm-workspace.yaml`. No Python,
native SQLite compilation, container, or external service is required for the app.

Optionally `cp .env.example .env`. API and Vite read root `.env`; existing shell
variables take precedence. Nothing from this file is committed. No credentials
are required by this application.

| Variable             | Default                        | Meaning                                                        |
| -------------------- | ------------------------------ | -------------------------------------------------------------- |
| `PORT`               | `8787`                         | API port and Vite's API proxy target                           |
| `FT_DB_PATH`         | `data/familytree.sqlite`       | SQLite path, resolved from repo root; `:memory:` is ephemeral  |
| `HOST`               | `127.0.0.1`                    | HTTP bind address                                              |
| `FT_BACKUP_DIR`      | `backups/` beside the database | Backup storage; explicit relative paths resolve from repo root |
| `FT_ALLOWED_ORIGINS` | localhost API and port 5173    | Comma-separated additional allowed browser origins             |

The web dev port is 5173 (`web/vite.config.ts`, strict port). Restart dev processes
after changing `.env`. `pnpm build && pnpm start` serves UI and API on `PORT`.
The API dev watcher polls TypeScript, SQL, and shared types so it also works in
shells where native file watching is restricted.
Vite preview is only an asset preview, without the API proxy; use `pnpm start` to
exercise the complete production app.

## Development loop

```sh
git status --short
pnpm format
pnpm check
```

`pnpm check` runs formatting, lint with zero warnings, strict type checks for all
packages, Node tests, then the Vite production build. CI uses the same command on
Node 24 and 26. Tests don't depend on a populated local database or built frontend;
static-serving tests create a temporary mock bundle.

Browser checks run separately: `pnpm exec playwright install chromium`, then
`pnpm test:e2e`. CI installs Chromium and runs that same command. Browser tests
start a built server with a temporary SQLite database; they do not use local data.
For concurrent runs, choose a free port with `FT_E2E_PORT=18879 pnpm test:e2e`.
Each run owns a unique result directory under ignored `test-results/`.

Target individual checks with `pnpm format:check`, `pnpm lint`, `pnpm typecheck`,
`pnpm test`, or `pnpm build`. `pnpm roundtrip` runs only the workbook integration
test. Database tests set an in-memory or temporary database path **before**
importing DB consumers. The runner isolates each test file in its own process.
Keep that ordering and process isolation when adding tests.

For a focused run:

```sh
pnpm --filter @ft/server exec node --test tests/import.test.ts
pnpm --filter @ft/web exec node --test tests/model.test.ts
```

Update manifests/lockfiles serially before running checks; pnpm may auto-install
when these disagree. For dependency changes, inspect `pnpm audit --prod`, run the
full checks, and retain workbook fidelity tests. Don't apply major migrations or
blind audit fixes without checking API and export compatibility.

## Data workflows

For day-to-day backups, restore instructions, and moving a family to another
machine, see the [operations guide](operations.md). The commands below are also
useful when developing against isolated data.

**Import replaces the configured database.** Stop the API before taking a backup
or importing via CLI. For a simple filesystem backup, stop the API so its SQLite
connection closes, then copy `data/familytree.sqlite` outside the working tree.
For a custom `FT_DB_PATH`, back up that path instead. If another process still has
the database open, use SQLite's backup tooling rather than copying only the main
file; active WAL files can contain recent edits. `pnpm backup` creates a consistent
SQLite backup; `pnpm restore /absolute/path/to/backup.sqlite` validates and installs
a backup while the app is stopped. Backups include more than workbook exports.

The app upgrades supported SQLite files in place on open using ordered,
transactional `PRAGMA user_version` migrations. Restore applies the same migrations
to the staged backup copy before installing it, leaving the original backup
untouched. Newer database versions are rejected; keep a pre-upgrade backup if
you may need to go back to an older app version. When adding persisted state,
keep old migration SQL frozen and account for both legacy and current History
snapshots.

```sh
pnpm run import                              # included root workbook
pnpm run import "/absolute/path/family.xlsm" # different workbook
pnpm run export                              # exports/family-tree-export.xlsm
```

Relative workbook arguments resolve from the repository root, regardless of pnpm's
package working directory. To exercise CLI import safely without touching data:

```sh
FT_DB_PATH=:memory: pnpm run import
```

That command prints an import report and discards the database on exit. To retain
an isolated database, set `FT_DB_PATH` to an absolute path in a temporary directory.
`pnpm test` and `pnpm roundtrip` use isolated memory databases or temporary
fixtures even when the shell defines a real `FT_DB_PATH`.

The ignored `data/` and `exports/` directories are not disposable caches. Keep the
canonical root workbook and existing user edits. XLSM export retains workbook
content according to the [documented boundaries](architecture.md#workbook-boundaries).

## Troubleshooting

- **Missing `node:sqlite`, TypeScript syntax errors, or unsupported warning flag:**
  check `node --version` and use Node 24 or 26. Do not add a separate TS runner.
- **No people shown:** a new database starts empty. Check `/api/health`, `FT_DB_PATH`,
  and whether you intended to import a workbook. Back up current edits first.
- **Port 5173 occupied:** stop the other frontend or select a Vite port explicitly
  (`pnpm --filter @ft/web dev --port 5174`), and add
  `FT_ALLOWED_ORIGINS=http://localhost:5174` to root `.env` before restarting the API.
  Strict mode prevents silent port drift.
- **API proxy fails:** use the same root `PORT` setting for both processes and
  restart them. Inspect the API process output and `/api/health`.
- **Production UI missing:** run `pnpm build` before `pnpm start`; assets are
  resolved from `web/dist` independently of the shell's working directory.
- **Install requests a modules-directory reset without a terminal:** run
  `CI=true pnpm install --frozen-lockfile` to rebuild generated dependencies. Do not
  remove data or reset the worktree to fix installation.
- **Large Vite chunk warning:** currently expected for the main graph/UI bundle;
  see [audit limitations](audit.md). Lazy chart views already split into chunks.
