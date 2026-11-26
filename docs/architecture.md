# Architecture

This is a three-package pnpm workspace. The active runtime is TypeScript ESM:
Node runs the API `.ts` files directly; Vite builds only the frontend. Root tooling
owns the TypeScript, ESLint, and Prettier versions. `tsconfig.base.json` shares strict,
no-emit settings; server/shared use NodeNext resolution and web uses bundler resolution.

## Request and data flow

1. React pages query `web/src/lib/api.ts` through TanStack Query.
2. In development, Vite proxies `/api` to Hono. In production, Hono serves `web/dist`
   and SPA deep links using absolute filesystem paths. Unknown API routes stay 404.
3. `server/src/routes/api.ts` validates input with Zod, delegates to services/data
   access, and enriches base person/graph values with generations and clusters.
4. `server/src/db/db.ts` opens one SQLite connection lazily and applies the idempotent
   `schema.sql`. Queries and snake_case ↔ camelCase row mapping live here.
5. `shared/types.ts` describes the API response contracts. It has no runtime exports.

`server/src/app.ts` constructs a Hono app without listening. `index.ts` initializes
the DB and HTTP listener. Tests use `app.request()` and never need an open port.

## Genealogy and UI boundaries

- `genealogy.ts` indexes parents, children, and spouses; derives trees, paths,
  cousin relationships, statistics, quality findings, and base graph/person views.
- `derived.ts` caches connected family components and absolute generations.
- `kinship.ts` derives relationship rollups and subtree statistics.
- API mutations invalidate both indexes using `invalidateAll()` in the routes.
  These are process-local caches; multiple concurrent server processes over the
  same SQLite file are not a supported deployment model.
- `web/src/canvas/model.ts` normalizes response shapes to `FlowModel`.
  `layout.ts` and `binaryLayout.ts` calculate positions and React Flow data;
  `FamilyCanvas.tsx`, `PersonNode.tsx`, and `MarriageEdge.tsx` render and interact.
- D3 visualizations live under `viz/`. Reusable controls and inspector UI live in
  `components/`. Pages compose queries and views; avoid moving DB logic into UI.
- Shareable studio state lives in query parameters assembled by `lib/links.ts`.
  Visual preferences, recent focus, theme, and onboarding state use localStorage.
  The database remains the source for person data.

## Workbook boundaries

The root `.xlsm` is the canonical integration fixture and default CLI import source.
Successful imports store the original bytes in `source_template` so exports use
the actual imported workbook. The source workbook is never modified on disk.

`excel/columns.ts` maps source fields by header name, not position. Import normalizes
gender, yes/no values, numeric fields, and missing-parent sentinels; keeps original
rows as JSON; resolves known references; and reports duplicate or missing PIDs.
The first complete record wins for duplicate PIDs, including relationships.

Replacement runs deletion, person/marriage inserts, template storage, metadata, and
import history in one transaction with deferred foreign keys. Any failure rolls
the whole replacement back. Successful imports save an undo snapshot in the bounded change history.
A successful import still replaces local edits; keep a separate SQLite backup.

XLSM export patches the imported OpenXML package by stable PID. Unchanged source
cells retain their formulas and formats; edited source cells become database values.
Deleted rows are removed and new people are appended. Existing derived formulas,
VBA and unrelated workbook parts are retained. Appended rows copy derived
formula templates with relative row references adjusted. Excel must recalculate formula results on open. Excel rendering
and macro execution require separate manual verification.

Without an imported workbook template, export creates a clean flat workbook.
XLSX and CSV provide portable tables including additional marriage metadata;
GEDCOM represents family relationships. Browser imports support XLSM, XLSX, CSV,
and GEDCOM through `routes/transfers.ts`, with preview, confirmation and stale-preview
protection. The CLI import command accepts workbook/CSV input directly and replaces
the configured database without the browser preview flow.

The browser's separate CSV/XLSX add/update mode uses the same parser's input
normalization but keeps nonblank patches instead of applying replacement defaults.
`services/import-updates.ts` plans the diff, validates parent changes across the
combined family, and delegates writes to `db/transfers.ts`. Applying a patch never
changes source workbook metadata or partner records; it uses the same transaction
and undo boundary as replacement. `routes/transfers.ts` binds the preview token
to the selected mode.

`db/history.ts` owns atomic savepoints and bounded undo snapshots, exposed through
`services/history.ts`; feature
routes add attachments, partner records, merges, places, dates and backups. These
are part of the same single-user database, not separate services. The archived
Python prototype has different model semantics and is not an alternative server.
