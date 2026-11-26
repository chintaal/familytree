# Family Tree plan by topic

Start with the product scope to see who the archive serves. Use the delivery chapter to choose a proposed milestone and find the test that would make it complete. The planning baseline is 27 November 2026.

| Chapter                                                         | Read it for                                                                               |
| --------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| [Product scope](01-product-scope.md)                            | Existing capabilities, four family journeys and product boundaries                        |
| [Records, evidence and custom fields](02-records-and-fields.md) | Field catalog, logical schema, validation, versioned DDL and migration behavior           |
| [Photographs, profiles and exploration](03-media-and-views.md)  | Portraits, albums, privacy, family shapes, and which views show which details             |
| [Engineering and preservation](04-engineering.md)               | Module ownership, refactoring, transfers, history, backups and performance targets        |
| [Workspace design](05-workspace-design.md)                      | Home, navigation, profile layout, chart density, search, keyboard and responsive behavior |
| [Delivery sequence and acceptance](06-delivery.md)              | Dependencies, first three implementation changes, test fixtures and release criteria      |

The same six chapters are available as a single document. Coding assistants can start with any of the three root briefs. Each contains the scope, milestone sequence, first implementation target and repository working agreements. The user guide describes the current app. [Single-file plan](../roadmap.md) · [AGENTS.md](../../AGENTS.md) · [CODEX.md](../../CODEX.md) · [CLAUDE.md](../../CLAUDE.md) · [User guide](../user-guide.md)

## Maintaining both editions

Edit the numbered chapters here. Their text after formatting is the source for the single-file edition. Keep the table of contents above the chapter marker in the single-file plan aligned when adding or renaming a chapter. Edit the shared agent brief in the root `AGENTS.md` and copy it to its two alternate filenames. Run this from the repository root after edits:

```sh
pnpm exec prettier --write docs/plan AGENTS.md
node --input-type=module <<'JS'
import { copyFileSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
const directory = "docs/plan";
const roadmap = "docs/roadmap.md";
const marker = "<!-- plan chapters -->";
const current = readFileSync(roadmap, "utf8");
const start = current.indexOf(marker);
if (start < 0) throw new Error("Missing chapter marker in roadmap");
const heading = current.slice(0, start + marker.length);
const chapters = readdirSync(directory)
  .filter((name) => /^\d\d-.*\.md$/.test(name))
  .sort()
  .map((name) => readFileSync(directory + "/" + name, "utf8").trimEnd());
if (!chapters.length) throw new Error("Missing plan chapters");
writeFileSync(roadmap, [heading, ...chapters].join("\n\n") + "\n");
for (const file of ["CODEX.md", "CLAUDE.md"]) copyFileSync("AGENTS.md", file);
JS
pnpm format:check
```
