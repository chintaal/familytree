# Working in Family Tree

## Product and engineering brief

This is the single-file handoff for coding assistants. The root `AGENTS.md`,
`CODEX.md` and `CLAUDE.md` carry the same instructions. Use the active request
to choose the scope of a change. The milestones below are proposals.
[Complete plan](docs/roadmap.md) · [Organized chapters](docs/plan/README.md)

Family Tree serves the person maintaining a private family archive. A relative
should be able to find someone by name, follow a relationship and inspect the
evidence for a fact or photo. Keep the working archive local, usable from one
computer, and recoverable from a complete SQLite backup. Preserve stable PIDs,
original workbook bytes, uncertain dates and the provenance of recorded facts.

**Starting point.** The app already provides seven Studio views, editable
profiles, multiple partners, kinship paths and cousins, duplicate review and
merge, quality checks, attachments and captions, four citable person facts,
a birth timeline, manual map pins, birthdays, import previews, whole-family
undo and backups. Person fields come from a fixed schema. Current profiles
show initials. Planning examples of custom fields and portraits describe
future behavior. Use the [user guide](docs/user-guide.md) for shipped workflows.

| Proposed milestone                        | What to deliver                                                                                                                                             | Acceptance example                                                                                                                                |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| M1. Profiles, fields and portraits        | Repair entry from Home, group profile details, support six custom field types and a primary portrait chosen from the person's own photos.                   | Keep the text value `0017`, numeric zero and an explicit “No” distinct. Reopen the same portrait and values after backup restore.                 |
| M2. Names, life events and evidence       | Repeatable names and events with precision, participants, places and claim-level citations. Start with death, residence and marriage dates on the timeline. | Two accounts of a birth can coexist with separate citations. A preferred claim controls the headline while the other remains inspectable.         |
| M3. Relationships and research            | Represent adoptive, step, foster and guardian relationships, partnership history, source reuse and unresolved research questions.                           | A blended family can see every recorded link. Biological ancestry results follow the selected relationship policy.                                |
| M4. Media collection                      | Albums, multi-person tagging, crop, caption, accessible description, date taken, place, photographer and credit.                                            | One group photo can illustrate two people and an event. Removing an album membership preserves their uses and original bytes.                     |
| M5. Exploration and print                 | Searchable field columns, progressive chart detail, bounded expansion, accessible lists and paginated or vector output.                                     | Inspect a repeated ancestor, return to the original selection and print a readable branch with page continuations.                                |
| M6. Recovery, exchange and private copies | Restore previews, selective recovery, reviewed mappings, export coverage and living-person redaction.                                                       | Preserve another person's later edit during a selective restore. Verify the downloaded private copy excludes the hidden metadata and image bytes. |

### Picking up the first milestone

1. **Entry and profile.** Trace `/?new=1` from `StudioShell` through the query
   flag and inspector in `StudioHub`. Verify add and cancel on empty and populated
   archives. Give the person header a stable identity, then make facts, family,
   media and evidence reachable by keyboard and on a narrow screen.
2. **Family-defined facts.** Use one family-wide definition catalog, stable option
   IDs and one optional typed value per person and definition. Start with short
   text, long text, number, partial date, yes/no and single choice. A field label
   is user data. SQL migrations owned by the app create the tables and indexes.
   The profile submits a typed operation. Validate both the value and the choice's
   owning field. Include clear, merge conflict, replacement and undo cases.
3. **Photographs.** Separate photos from documents and open a selected photo at
   reading size. Persist a primary portrait reference in SQLite. Keep originals
   and captions, clear a deleted portrait reference atomically and fall back to
   initials. Rehearse two-portrait merge, undo and restore on a synthetic family.

Record release proof and advance a milestone after its acceptance checks pass.
The delivery chapter gives file entry points and cases for these changes.
[Milestones and acceptance](docs/plan/06-delivery.md) · [Schema and field examples](docs/plan/02-records-and-fields.md)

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
