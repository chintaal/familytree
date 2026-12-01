# Family Tree

A local-first, self-hosted family-tree application: a SQLite twin of the included
`Family Details new format 2026 V1.6T.xlsm` workbook, with interactive visualizations
and Excel import/export. No cloud account is required.

**[Documentation home](docs/README.md)** · [User guide](docs/user-guide.md) ·
[Installation, backups, and recovery](docs/operations.md) · [HTTP API](docs/api.md)

## Get started

Use **Node 24 or 26** and **pnpm 11.5.2** (pinned in `package.json`; `.node-version`
selects Node 24). Install pnpm with `npm install --global pnpm@11.5.2` if needed.

```sh
pnpm install --frozen-lockfile
# Optional: cp .env.example .env
pnpm dev
```

Open [localhost:5173](http://localhost:5173). The API runs on port 8787; the app
starts with an empty database if none exists. Choose **Add person** to start from
scratch or use **Import → Replace family** to preview the included workbook or
one of your own. **Replacement overwrites the current family**, including local
edits. [Back up existing data first](docs/operations.md#create-and-keep-backups).
The default database is `data/familytree.sqlite`. The source file is never rewritten.

To serve the production build from one process:

```sh
pnpm build
pnpm start
```

Open [localhost:8787](http://localhost:8787), including direct links to person pages.

## Commands

Run from the repository root:

| Command                             | Purpose                                                                 |
| ----------------------------------- | ----------------------------------------------------------------------- |
| `pnpm dev`                          | Watch API and Vite frontend                                             |
| `pnpm check`                        | Format, lint, type checks, tests, and production build; also used in CI |
| `pnpm format` / `pnpm format:check` | Apply / check Prettier formatting                                       |
| `pnpm lint`                         | ESLint and React hook rules, with no warnings allowed                   |
| `pnpm typecheck`                    | Check server, shared contracts, and web                                 |
| `pnpm test`                         | Isolated API, import, workbook fidelity, and frontend model tests       |
| `pnpm roundtrip`                    | Workbook fidelity test only; uses memory, never the local database      |
| `pnpm run import [path.xlsm]`       | Replace configured data from a workbook; paths relative to repo root    |
| `pnpm run export`                   | Write `exports/family-tree-export.xlsm`                                 |
| `pnpm build` / `pnpm start`         | Build web assets / run production API and UI                            |

Optional configuration in root `.env`: `PORT` (API and Vite proxy target) and
`FT_DB_PATH` (absolute or repo-relative SQLite path). Shell variables take precedence.
See [setup and troubleshooting](docs/development.md).

## What it does

- **Studio:** customizable family trees with Branches, Hourglass, Descendants,
  and Ancestors presets, plus graph, pedigree, and grid views.
- **Overview:** totals, generation pyramid, branch matrix, and quality snapshot.
- **People:** search/filter, add/edit/delete, profiles, relatives, and studio links.
- **How Related? / Cousins:** kinship labels, connecting paths, degree/removal groups.
- **Data Quality:** missing fields, broken references, cycles, duplicates, isolation.
- **Import / Export:** preview and replace from XLSM, XLSX, CSV or GEDCOM; add or update
  people in place from CSV or XLSX; export in all four formats.
- **Family records:** attachments, partner records, merge previews, undo history,
  timelines, locally positioned places, birthdays and SQLite backups.
- **Genealogy evidence:** [reusable sources and citations](docs/citations.md) for
  birth details and parent links, with optional links to existing attachments.

Keyboard: `⌘K` / `Ctrl+K` command palette, `?` shortcut help, `1–4` switch Studio views.

## Repository

```text
server/       Hono API + node:sqlite + SheetJS; src/, scripts/, tests/
web/          React + Vite + Tailwind + React Query + React Flow + D3; src/, tests/
shared/       TypeScript API contracts (type-only)
e2e/          Playwright browser workflows with isolated test data
docs/         Architecture, development workflows, audit and validation evidence
archive/      Preserved Python prototype (not part of the running application)
.github/      CI using the same local checks, on Node 24 and 26
data/         Local SQLite database (ignored)
exports/      Generated workbook exports (ignored)
```

For planned features, start with the [complete product and engineering plan](docs/roadmap.md)
or its [organized chapters](docs/plan/README.md). Each coding assistant entry point
contains the same project brief and working agreements.
[AGENTS.md](AGENTS.md) · [CODEX.md](CODEX.md) · [CLAUDE.md](CLAUDE.md)

For the current implementation, see [architecture](docs/architecture.md),
[development](docs/development.md), [import/export](docs/import-export.md)
and [validation evidence](docs/audit.md).

Workbook tests compare every modeled person field, marriages, sheet names, VBA
bytes, and retained formulas. They do not execute macros or verify Excel rendering.
Export updates edited source cells using stable PIDs and retains existing derived
formulas for Excel to recalculate; see [workbook boundaries](docs/architecture.md#workbook-boundaries).

Browser validation: `pnpm exec playwright install chromium`, then `pnpm test:e2e`.
Backup: `pnpm backup`. Restore with the app stopped: `pnpm restore /absolute/path/to/backup.sqlite`.
