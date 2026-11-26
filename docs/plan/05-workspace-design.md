## Workspace design

### Home, search and navigation

An empty archive has two primary entry points, **Add the first person** and **Preview an import**. Both should work from the home screen on a phone. For a populated archive, let the historian resume a person or branch, find a relative, or open a different view. Show counts with their meanings. A connected component is a group linked by the recorded relationships. A branch label is assigned by the family. The two may differ.

Retain the existing deep links and keyboard shortcuts while grouping navigation by task. **People** finds and edits records. **Studio** explores relationships. **Heritage** connects events, places and media. **Quality**, **History** and **Import / Export** support archive maintenance. Link back from a task to the person or selection that opened it. Keep recent-person names consistent with the currently open family after restore or replacement.

Search suggestions should show display name and a useful distinction such as date, place, parent or PID. Match supported aliases and alternate scripts once names are repeatable. A user can open a result with Enter and return to the results with Back. A search for an absent person offers a deliberate path to quick entry, carrying the typed name into a draft.

### Profile composition

On a wide screen, use the main column for the selected section and a smaller column for immediate relationships. On a narrow screen, keep the identity header, edit action and section navigation first, then show the selected details as a single column. Put content in this order:

| Area     | Visible at rest                                                                                             | Deliberate action                                                             |
| -------- | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Identity | Portrait or initials, preferred name, distinguishing dates with precision, living status when recorded, PID | Edit identity, open the focused tree, inspect other names                     |
| Facts    | Short list of recorded built-in and pinned family fields                                                    | Show all groups, add a missing fact, inspect evidence or change a value       |
| Family   | Parents, partners and children grouped by role. Show relationship kind when available                       | Open relative, see full sibling/partner groups or follow a path               |
| Life     | Ordered events with date expression, place and cited source count                                           | Expand an event, inspect a conflicting account or add a memory                |
| Media    | Selected portrait and a few recent or pinned photographs, with a count                                      | Browse the gallery, open a photograph at reading size or download an original |
| Evidence | A source beside the fact it supports, with a locator if present                                             | Open the cited page or review every claim using the same source               |

In reading mode omit empty optional groups and give one **Add information** action. In edit mode expose unset fields, labels, formats and validation beside their inputs. Keep a stored zero or “No” visible. For a fact with two claims, show the preferred value with a link such as **2 accounts**. The evidence panel keeps each claim's exact text and citations together. A normal profile read should work without loading the full family graph or original-resolution photos.

### Choosing what a chart displays

1. **Context.** Open a focused chart with the root's name, relationship direction, depth and active filters visible. “Show more ancestors” should tell the reader which generation it expands. Re-centering and Back should preserve a way to return to the former root.
2. **Density.** In compact mode, render names and clear edges. At normal density, add dates or place. A detail panel carries the portrait, custom values, sources and navigation. For each encoding, include a named legend and a text or line-style cue.
3. **Choice of surface.** Pedigree answers “who came before?”, descendants answers “who follows?”, and Relate answers “through whom?”. A fan or sunburst summarizes distribution and links to the corresponding list. A printable chart uses the selected branch, depth, field choices and page boundaries.
4. **Large results.** Start the People grid with name, PID, date, branch and status. A column chooser adds optional built-in and family fields. Use typed filters and sort numbers numerically. Put missing values last in either direction. Store view preferences separately from family records. Restore focus and scroll position after returning from a profile.
5. **Edge conditions.** Test page load, empty archive, empty filtered results, partial data, failed request, deleted person, unavailable image and stale edit. Offer a recovery action specific to each state. Preserve unsaved form input after a validation failure.

### Visual and interaction checks

Use a shared type scale for titles, names, dates, metadata and form labels. Keep chart and record surfaces legible in both existing themes. Reserve strong emphasis for the selected person, the next action and problems that need attention. Locally served assets and the family's photos keep the experience usable offline. Use icon-and-text actions for unfamiliar operations. A portrait thumbnail should have a meaningful accessible name wherever it opens another action.

Test the identity → facts → photo → return journey using a keyboard and visible focus. Reflow profile text and actions at 320 CSS pixels. A two-dimensional map or pedigree can have its own scroll region with a list alternative. Test touch, reduced motion and long names at increased zoom. These checks apply to the proposed screens and can be measured independently of a full accessibility audit. [W3C keyboard guidance](https://www.w3.org/WAI/WCAG22/Understanding/keyboard.html) · [W3C reflow guidance](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html)
