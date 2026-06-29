# 🌳 Family Tree

A **local-first, self-hosted** web app that is a faithful **twin** of the
`Family Details … .xlsm` genealogy workbook in **SQLite**, with interactive
tree/graph visualizations and **import/export that round-trips the original Excel file**.

- **No cloud, no accounts** — everything runs on your machine against a local `.sqlite` file.
- **Excel is still your interchange format** — import the workbook, edit in a real UI, export a
  faithful `.xlsm` (macros + all sheets preserved) that re-imports identically.

## Quick start

```bash
pnpm install        # one time
pnpm run import     # load the workbook in the repo root into SQLite (data/familytree.sqlite)
pnpm dev            # API on :8787, web on :5173  → open http://localhost:5173
```

Production-style single server (serves the built UI from the API):

```bash
pnpm build && pnpm start   # → http://localhost:8787
```

## What it does

- **Dashboard** — totals, people-per-generation, family-branch breakdown (twin of `Statistics`).
- **All People** — searchable/filterable table; add/edit/delete people.
- **Person profile** — relatives, inline editing, jump to tree / pedigree / cousins.
- **Descendant tree** (D3) — twin of the `TopDown` sheets, interactive: pan/zoom, depth control,
  click-to-re-root, couple nodes, gender colors.
- **Ancestor pedigree** (D3) — twin of the `Ancestors` sheet.
- **Family graph** (Cytoscape) — the whole branch as a graph; parent arrows + marriage edges.
- **How Related?** — pick any two people; get the kinship label ("first cousins once removed")
  and the connecting path.
- **Cousins** — twin of the `Cousins` sheet, grouped by degree/removal.
- **Data Quality** — missing DOB/gender/place, broken refs, cycles, duplicates, isolated people.
- **Import / Export** — `.xlsm` (faithful twin), `.xlsx`, `.csv`, `.ged` (GEDCOM).

## Architecture

```
shared/   TypeScript types shared by server + web (import-type only, zero runtime)
server/   Hono API + node:sqlite + SheetJS   (Node 26 runs the .ts directly)
  src/db/        schema.sql + typed data-access layer
  src/excel/     columns (header map + normalizers), import, export
  src/services/  genealogy: ancestors, descendants, cousins, kinship, stats, quality, graph
  src/routes/    REST API
  scripts/       import-xlsm · export-xlsm · roundtrip-test
web/      React + Vite + Tailwind v4 + TanStack Query + D3 + Cytoscape
```

### Why these choices
- **SQLite via Node's built-in `node:sqlite`** — no native compilation (important on Node 26),
  recursive CTEs supported. The schema models only the *source* columns; everything Excel
  derives (children lists, counts, name lookups, grandparents) is recomputed.
- **SheetJS with `bookVBA` + `compression`** — export starts from the stored original workbook,
  overwrites only the source columns (matched by Person ID), and leaves the derived columns'
  formulas for Excel to recalc. Macros and all 7 sheets survive; output ≈ original size.

## Import / Export fidelity

- **Import** reads the `Data` sheet **by column header** (robust to reordering), normalizes
  gender (`m/f → M/F`), maps `DNA`/`#N/A`/blank parents to roots, stores the original row
  (`raw_json`) and the original file bytes for faithful export.
- **Export** reproduces a `.xlsm` that opens with macros + Statistics/Ancestors/TopDown intact.
- **Round-trip guarantee:** `pnpm run roundtrip` imports → exports → re-imports and asserts all
  2,078 people + relationships are identical.

## Useful commands

```bash
pnpm run import [path.xlsm]   # import a workbook (defaults to the one in repo root)
pnpm run export              # write exports/family-tree-export.xlsm
pnpm run roundtrip          # golden import→export→import equality test
```

## Roadmap (nice-to-haves)

Photos/documents per person · timeline + map from `Place` · duplicate merge · undo/history ·
print/PDF of any chart · birthday reminders (once DOB is filled) · GEDCOM **import**.
```
