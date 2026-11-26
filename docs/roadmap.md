# Development roadmap

Family Tree is a local, single-user tool. Keep the Excel round trip, privacy, and
recoverability intact while extending the genealogy model. This is a prioritized
backlog, not a claim that all items are scheduled.

## Current baseline

- Core Studio, profiles, relationship tools, quality reports, attachments,
  partner records, duplicate merge, heritage views, chart printing, history,
  SQLite backups, and [genealogy sources and citations](citations.md) are implemented.
- Transfers support replacement from XLSM, XLSX, CSV, and GEDCOM. Add/update from
  CSV/XLSX is a conservative first version: exact IDs, nonblank person fields,
  parent links, no deletions, and no partner changes. See [transfer rules](import-export.md).
- Existing proof covers workbook package fidelity, not Excel rendering or macro
  execution. Validate those on a disposable export in desktop Excel before a
  workbook-sensitive release. Do not open or rewrite the canonical fixture as a
  writable validation target.

## Next milestones

| Feature             | First useful slice                                                                                                                                               |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Life events         | Add dated death and residence records. Bring existing marriage dates into the timeline and label partial dates without inventing missing values.                 |
| Richer family links | Add typed adoptive and step links without replacing the existing biological ancestry calculation or workbook columns.                                            |
| Targeted recovery   | Show what a history restore would change. Introduce per-person restore only if it can preserve later unrelated edits.                                            |
| Import improvements | Consider explicit clearing, partner changes, or reviewed cross-file GEDCOM matching as separate modes or steps. Never guess identity by name.                    |
| Print and scale     | Measure initial Studio load and large-tree interactions using fixtures. Prioritize vector or paginated output if large trees are routinely printed.              |
| Sharing             | Treat private read-only sharing as a separate decision. Design access controls and protection for living people before opening the app beyond the local machine. |

## Handoff checklist for coding agents

1. Read [AGENTS.md](../AGENTS.md), inspect `git status --short` and relevant diffs, and
   identify the smallest change that meets the feature's acceptance criteria.
2. For server features, keep SQL in `server/src/db/`, rules in `server/src/services/`,
   and transport in `server/src/routes/`. Use `shared/types.ts` for the contract.
   For browser features, use `web/src/lib/api.ts` and keep domain logic testable
   without a browser where possible.
3. Add focused tests first for failure modes that can lose data: stale previews,
   partial writes, invalid relationships, history, and compatibility with earlier
   files. Test API behavior through `createApp().request()` and browser behavior
   with the existing Playwright-owned database.
4. Run `pnpm check` and the relevant Playwright journey. Record versions, test
   results, and any checks that could not run. Preserve unrelated staged and
   unstaged changes. Never use the real database to prove that an import works.
