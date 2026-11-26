# Repository audit — 17 November 2026

## Scope and preservation

The audit began on `be678aa` with substantial staged, unstaged, and untracked work.
The existing index was preserved. The root canonical XLSM and ignored local SQLite
database were not used as writable validation targets. Python prototype files were
moved byte-for-byte to `archive/python-backend/`, rather than deleted. Existing
local environments, exports, launcher preferences, and data were retained.

Production features and transfer changes were developed concurrently in this checkout.
The cleanup covers repository structure, common tooling, documentation, the app
factory, and regression checks against the combined source.

## Starting validation baseline

| Check                                                 | Starting result                                                         |
| ----------------------------------------------------- | ----------------------------------------------------------------------- |
| `CI=true pnpm install --frozen-lockfile`              | Passed after rebuilding the existing generated node_modules layout      |
| `pnpm build`                                          | Passed; main JavaScript bundle exceeded Vite's 500 kB warning threshold |
| `pnpm --filter @ft/web exec tsc --noEmit`             | Failed: missing Node types and `__dirname` in Vite configuration        |
| `FT_DB_PATH=<temporary path> pnpm roundtrip`          | Passed: 2,078 people, 571 marriages, only selected fields compared      |
| Standard lint/format/server type checks/unit tests/CI | Absent                                                                  |

The original round-trip script replaced the configured database and restored the
canonical workbook afterward; it could silently discard local edits. It was run
only against an explicit temporary database during baseline collection, then
replaced with an in-memory Node test. The original production static paths were
relative to cwd, although pnpm starts the server from `server/`.

## Implemented cleanup

- Kept the existing `server/`, `web/`, `shared/` workspace boundaries.
- Archived the inactive Python prototype, which had no ASGI app, routes, tests, or
  active callers. No source workbook or user database was removed or relocated.
- Added root `AGENTS.md`, a README entry point, architecture and development docs,
  `.env.example`, `.editorconfig`, a Node version file, and consistent ignore rules.
- Pinned pnpm, centralized TypeScript/dev tooling, added strict no-emit checks for
  each active package, and enabled Node-compatible erasable TypeScript syntax.
- Added Prettier, ESLint and React hook checks, repeatable package scripts, and CI
  that executes the same `pnpm check` command on Node 24 and 26.
- Split app construction from listening; static assets and SPA links resolve from
  absolute paths, while unknown API paths remain JSON 404s. Concurrent production
  middleware and shutdown handling were retained.
- Made root environment loading and data/workbook paths independent of cwd, with
  shell-variable precedence. Kept local import/export commands explicit.
- Added source polling to the API dev command after native file watching hit
  `EMFILE` in the macOS sandbox. If either dev process fails, the other stops too.
- Corrected base-vs-enriched API type boundaries and concrete hook dependency issues;
  removed proven unreachable helpers. Formatting changes are mechanical.
- Added isolated tests for HTTP behavior, config, cache invalidation, duplicate
  imports, replacement rollback, invalid files, canvas models, and URL construction.
  The workbook test compares all Person fields, marriages, VBA, sheets, and formulas.
- Updated Hono, its Node adapter, React Router, Zod, and SheetJS. The Zod migration
  keeps the merge choices object accepting string keys and the existing choice values.
- Corrected XLSM shared-formula handling next to self-closing XML cells. The
  regression test also checks that dollar signs survive XML replacement literally.

## Validation evidence

| Check                                     | Result                                                                                                     |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `pnpm install --frozen-lockfile`          | Passed in the working tree and a temporary source copy with no pre-existing dependencies or data           |
| `pnpm check`                              | Passed on Node 24.22.3 and 26.0.0, including 34 server tests, 4 web tests, and the production build        |
| `FT_E2E_PORT=18879 pnpm test:e2e`         | All 8 Chromium tests passed on Node 24 and 26. Chromium required execution outside the macOS shell sandbox |
| `FT_DB_PATH=:memory: PORT=18887 pnpm dev` | API health and Vite proxy passed. The API also restarted after a source edit in the temporary copy         |
| `pnpm audit --prod`                       | No known vulnerabilities reported                                                                          |
| Local documentation links and CI workflow | Local paths and headings resolve. The workflow passes actionlint                                           |

The suite checks API and SPA routing, isolated data operations, genealogy,
transfer preview and undo, CLI backup and restore, and the workbook round trip.
The workbook check compares all modeled person and marriage fields for 2,078
people and 571 marriages, plus sheet names, VBA bytes and formulas.

The initial frontend type-check failure was due to the old TypeScript setup.
Subsequent validation caught transfer fidelity failures and a shared-formula
regression in the combined checkout. The focused transfer and workbook tests
cover those cases.

The source workbook and local database match their starting SHA-256 hashes. All
eight archived prototype files match their original Git blobs. Generated test and
build output remains ignored.

## Remaining limitations

The main Vite bundle exceeds the 500 kB warning threshold, as it did at baseline.
Excel rendering, VBA execution, and broader third-party spreadsheet compatibility
require manual checks. Shared formulas expanded by SheetJS can interpret text such
as `"P1"` inside a formula as a relative reference. Review exports of workbooks with
such formulas before relying on the recalculated values. The hosted GitHub Actions
workflow has not run.

## 24 November 2026 follow-up

After adding non-destructive CSV/XLSX import and Studio layout regressions,
`pnpm check` passed on Node 24.22.3 and 26.0.0 (40 server tests and 7 web tests,
including the canonical workbook round trip). All 9 Playwright Chromium tests
passed on both versions using owned temporary databases. `pnpm audit --prod`
reported no known vulnerabilities.

New coverage checks mode-bound and stale previews, conflict blocking, in-place
preservation of family data, atomic rollback on a simulated write failure,
no-op imports, and undo. Studio tests cover shared ancestors, duplicate
descendant/partner nodes, and dense sibling layouts. The real database and source
workbook were not modified. Desktop Excel rendering and macro execution and hosted
CI were not run; the main Vite bundle still exceeds the warning threshold.

## Genealogy citations milestone — 24 November 2026

On Node 26.0.0 with pnpm 11.5.2, `pnpm check` passed (46 server tests, 7 web tests,
including the canonical workbook round trip). All 10 Playwright Chromium tests
passed using the harness-owned database. New coverage includes opening old SQLite
files, failed-migration rollback, restoring v1 and current backups, undo across
history formats, and evidence retention or removal on edits, merge, and import.
The profile browser journey covers source reuse, citation editing, and History
restore. Neither the real database nor the source workbook was modified.

Desktop Excel rendering, VBA execution, and hosted CI were not run. Vite still
warns about the 500 kB limit (main chunk about 890 kB minified).
