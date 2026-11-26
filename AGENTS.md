# Working in Family Tree

## Repository map

- `server/src/`: Hono HTTP API, SQLite access, workbook I/O, genealogy services.
- `server/scripts/`: API dev watcher and data import, export, backup, and restore commands.
- `server/tests/`: Node test runner tests; databases use isolated memory or temporary fixtures.
- `web/src/`: React UI. `pages/` compose screens, `components/` hold reusable UI,
  `canvas/` converts API data and computes React Flow layouts, `viz/` holds D3 views,
  and `lib/` holds API calls, URL helpers, preferences, and utilities.
- `web/tests/`: Node tests for browser-independent model and URL functions.
- `shared/types.ts`: API contracts; use `import type` only. No shared runtime logic.
- `docs/`: architecture, development workflows, and audit evidence.
- `e2e/`: Playwright browser workflows with a harness-owned temporary database.
- `archive/python-backend/`: preserved, inactive prototype; outside active tooling.
- Root `.xlsm`: canonical workbook fixture and default CLI import source. Preserve it.
- Ignored `data/` and `exports/`: valuable local databases and generated exports.

## Setup and workflow

Use Node 24 or 26 and the pinned pnpm 11.5.2 (`packageManager` in `package.json`).
Run commands from the repository root:

```sh
pnpm install --frozen-lockfile
pnpm dev
pnpm format
pnpm check
```

Optional: copy `.env.example` to `.env`. Both API and Vite read the root file;
shell environment variables take precedence. `FT_DB_PATH` resolves from the repo
root; `:memory:` creates an ephemeral database. Default API/web ports: 8787/5173.

Before changing code, inspect `git status --short` and relevant staged and unstaged
diffs. Preserve existing work. Do not stage, commit, reset, or overwrite other edits.
Change dependency manifests serially, then run `pnpm install --frozen-lockfile` before
parallel read-only checks (pnpm may auto-install if manifest/lock state differs).

## Boundaries and conventions

- TypeScript ESM throughout. Use explicit `.ts`/`.tsx` suffixes for relative imports,
  type-only imports for interfaces, and erasable TypeScript syntax (Node executes
  server `.ts` files directly). No server transpilation or Python setup is required.
- SQL and row mapping belong in `server/src/db/`; relationship computation belongs
  in `services/`; HTTP validation and response enrichment belong in `routes/`.
  Base genealogy values omit cluster/generation fields added at the API boundary.
- `app.ts` constructs the app without listening; `index.ts` opens the DB and port.
  Use `createApp()` / `app.request()` for HTTP tests.
- After API writes, invalidate both genealogy and derived caches via `invalidateAll()`.
  Direct DB writes in tests must invalidate caches before querying services.
- Workbook source header mapping lives in `server/src/excel/columns.ts`. Keep
  import/export in sync; preserve PIDs, null sentinels, the original template, VBA,
  non-Data sheets, and derived formulas. Replacement imports must be atomic.
- Keep replace and add/update import semantics separate. The latter plans against the
  current family, patches nonblank person fields by exact PID, and never changes
  partner records or the workbook template. Preview is read-only; confirmation must
  bind to the input, mode, and current database revision. Both modes use history.
- Frontend requests go through `web/src/lib/api.ts`; use `lib/links.ts` to construct
  studio URLs. React Query owns server data; URL parameters own shareable view state.
- Keep pure canvas/model logic separate from React/browser effects. Hook dependency
  arrays must describe captured values; explain any necessary lint suppression.
- Prettier owns formatting; ESLint owns correctness and hook rules. Follow existing
  components and CSS tokens; avoid introducing another UI or state framework.

## Validation and data safety

`pnpm check` runs format check → lint → all package type checks → tests → Vite build.
Individual commands: `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`,
`pnpm build`. CI runs the same `pnpm check` on Node 24 and 26. Browser checks run separately:
`pnpm exec playwright install chromium`, then `pnpm test:e2e`. Never point browser
tests at a user database or weaken temporary-workspace ownership checks.

`pnpm roundtrip` runs only the canonical workbook fidelity test. It deliberately
ignores `FT_DB_PATH` and uses memory; `pnpm test` is also safe for local data (memory or owned temporary fixtures).
Tests use Node's built-in runner, colocated under each active package's `tests/`.
Add focused behavior tests for changed risks; don't require the real user database.

**`pnpm run import [path.xlsm]` replaces the configured database.** Never use it
against the user's database merely to validate code. Use an absolute temporary
`FT_DB_PATH` when exercising CLI import. Relative workbook arguments resolve from
the repository root. Export does not replace data: `pnpm run export` writes to
ignored `exports/`. See [development](docs/development.md) for backup instructions.

Do not delete the workbook, SQLite files, exports, archives, or ignored environments
as cleanup. Do not treat a Vite build alone as type checking, or the workbook test
as proof of Excel rendering/macro execution. Track dependency audit and browser
coverage limits honestly in [audit evidence](docs/audit.md).

Use the [roadmap](docs/roadmap.md) to identify the next scoped feature and its
acceptance checks. When adding persisted data, account for migration from the current
schema, backup/restore, history snapshots made before and after the migration, and what
interchange formats do or do not carry. Use synthetic family data in new tests.
