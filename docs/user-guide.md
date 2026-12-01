# Family Tree user guide

Use Family Tree to record relatives, trace relationships, and document what you
know about your family. Edits go to the app's SQLite database, not back into the
spreadsheet you imported. See [installation and startup](operations.md#install-and-start)
if the app isn't running yet.

## Start a family

- **Starting from scratch:** choose **Add person**, enter a full name, and save.
  Start with someone you know well. Add relatives as separate people, then edit
  the child's profile to select their recorded parents.
- **Starting from a file:** open **Import** in the sidebar, select **Replace
  family**, and choose your XLSM, XLSX, CSV, or GEDCOM file. Selecting the file
  gives you a preview; the family doesn't change until you confirm. Review counts,
  warnings, and sample records before choosing **Import family**.
- **Updating an existing family from a table:** choose **Add/update records**
  for CSV or XLSX when the file uses the same Person IDs. Review the proposed
  additions and field changes, resolve any blockers, and choose **Apply updates**.
  Blank cells don't clear existing values. Partner records are not updated in
  this mode.

If the app already contains data, create a [complete backup](#undo-and-backups)
before a large change. **Replace family** replaces the entire working family,
including local photos, citations, and saved map positions. It isn't a
spreadsheet merge. See [Import and export](import-export.md) for supported
columns, limits, and format details.

## Find and edit people

Open **People** to filter by name, Person ID, or place. Select a row to open
its profile. You can also use the search bar (or `⌘K` / `Ctrl+K`) from any page.
On a Studio canvas, selecting a person opens an inspector; choose **Profile**
to work with the full record.

On the profile, choose **Edit**, make changes, and choose **Save changes**.

| Field                                   | How to use it                                                                                                                                                                                                        |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Person ID (PID)**                     | The stable identifier used by links and imports. New people added in the app receive an ID automatically. Check the ID when people share a name.                                                                     |
| **Date of birth**                       | Use `YYYY-MM-DD`, `YYYY-MM`, or `YYYY`, depending on what you know. Don't invent a day or month. Approximate text can be saved, but it won't appear in the birth timeline or birthday calendar.                      |
| **Father / Mother**                     | Choose an existing profile for each known parent. Use the child’s record to set the link; the parent’s children list is derived from it. Leave unknown parents unset. An edit can't make someone their own ancestor. |
| **Living status**                       | Choose **Living**, **Deceased**, or **Unknown**. **Unknown** is not equivalent to **Deceased**. This setting affects birthday eligibility; it doesn't hide a profile.                                                |
| **Branch / side**                       | A label you assign, used for grouping and filtering. It does not create a relationship. The Galaxy groups people by actual recorded connections instead.                                                             |
| **Place / Comment**                     | Record a place name and add context or uncertainty in the comment. Enter map coordinates separately under **Heritage**.                                                                                              |
| **Sibling number / Identity confirmed** | Optional recordkeeping fields. Sibling number is not a relationship link.                                                                                                                                            |

### Partners, files, and evidence

- In **Marriages & partners**, choose **Add partner**, select an existing person,
  and enter any known date, place, or status. **Primary partner for both people**
  designates the pairing shown in the primary spouse field. Use **Edit** to update
  an existing pairing, or **Remove** to remove a link without deleting either
  person. Parent links are recorded separately on each child's profile.
- In **Photos & documents**, choose a file, optionally enter a caption, and
  upload it. Accepted files are PNG, JPEG, WebP, PDF, UTF-8 text, or DOCX, up to
  10 MB each. You can edit captions, download files, or remove attachments.
- In **Sources & citations**, create or reuse a source such as a register or
  interview, then cite it for a specific birth date, birth place, father link,
  or mother link. Add a locator such as a page number. A source may link to an
  uploaded file, but attaching a file by itself doesn't cite a claim. Changing
  the value of a cited field unlinks its citations; see the
  [evidence guide](citations.md) for details.

### Correct duplicates or delete a record

Open **Quality → Merge duplicates**, or choose **Review merge** alongside a
possible duplicate. Verify dates, relatives, and sources first: matching names
alone aren't proof that two records describe the same person.

1. In **Keep this person & ID**, pick the profile that should survive.
2. In **Merge this person into it**, select the duplicate and choose **Preview merge**.
3. Check the referenced records and choose which value to retain for each conflict.
   Empty fields can be filled from the duplicate. Discarded values lose their
   citations, but the source records remain.
4. Confirm and choose **Merge people**. Only the kept Person ID survives.
   If the preview goes stale after another edit, preview again.

For a record you want to remove rather than combine, open its profile and choose
**Edit → Delete person**. This also clears links to that person. If you made
a mistake, use [History](#undo-and-backups) before making more edits.

## Explore the family

Start in **Studio** and select a person or a connected family, or use a shortcut
to choose a view. A **root** is the person whose ancestors or descendants the
view starts from.

| Key | View         | Use it to…                                                                              |
| --- | ------------ | --------------------------------------------------------------------------------------- |
| `1` | **Graph**    | Explore parent and partner links together. Use the branch buttons to narrow the view.   |
| `2` | **Tree**     | Explore ancestors, descendants, spouses, and cousins around a person.                   |
| `3` | **Pedigree** | Trace parents and earlier ancestors. Double-click a person to make them the new root.   |
| `4` | **Grid**     | Scan and sort records. Click a row to inspect it; double-click to open its family tree. |

In Tree, use **Tree layout** to choose **Family Branches** for both sides of
the family, **Hourglass** for ancestors on one side and descendants on the other,
**Descendants** to follow each child’s branch, or **Ancestors** to trace back
from the focused person. Switching layouts keeps the same focus. Each preset
remembers its own branch filters, direction, and branch spacing in this browser.

On Graph, Tree, and Pedigree, use the zoom and fit controls to reframe the
canvas. Click a node to inspect it, or select one person and `Shift`-click
another to compare them. In **Tree**, clicking a spouse re-centers the chart on
that person and shows both sides of the marriage. Click the focused person
again to inspect them, or double-click anyone to make them the focus. To put a
photograph on someone’s tree card, open
their profile, find the image under **Photos & documents**, and choose **Use as
portrait**. Names remain visible for people without a portrait.

Open **Settings** in the chart toolbar, or **Chart settings** from the main
navigation. **Person cards** controls portraits, names’ supporting details,
shape, finish, size and color; **Canvas** controls the legend, grid, minimap and
lineage highlighting; **Layout** controls spacing, parent connector style and Tree direction. In Tree, set
**Branch spacing** to **Separated** (the default) or **Wide** to give each
branch its own lane across generations, or use **Compact** for tighter rows.
**Connect children to → Marriage line** draws one link for a child whose parents
share a visible marriage; **Each parent** draws separate links.
**Family branches** sets ancestor and descendant generations independently
and toggles spouses, spouses’ family branches, and siblings and cousins.
Two ancestor generations reach first cousins. These preferences
are saved in this browser. Turning portraits off does not change anyone’s
profile photograph.

Open **Export** and choose **Download PNG** for a visual chart or **Print / PDF** to
open the browser print dialog, where you can select **Save as PDF** if
available. Inspect the output before sharing it. A Studio URL can reopen the
same view, Tree preset, or focused person in the **same family database**; it
doesn't publish the family, carry local styling preferences, or grant access.

### Find a relationship

Open **Relate** and select **Person A** and **Person B**. Read the label in
directional order: **B is A's …**. Follow the displayed path to see which
recorded people and links connect them. **No known relationship** means the
app found no connection in the current records, not that the people cannot be
related. Use **Cousins** on a profile to browse detected cousins by degree and
removal (the difference in generations).

### Check coverage and explore heritage

- **Overview** summarizes the recorded family, including generations and
  branches. Counts reflect this database, not necessarily the entire family.
- **Quality** flags missing birth dates, genders and places, isolated people,
  broken parent references, ancestry cycles, and duplicate names. Start with
  incorrect links, since they affect multiple charts and relationship results.
  Leave genuine unknowns blank instead of guessing just to reduce counts.
- **Heritage → Timeline** shows births with usable calendar dates, including
  year-only and month-only dates. Filter by name, place, or year.
- **Heritage → Places** lists recorded place names. Choose one, enter latitude
  and longitude in decimal degrees, and choose **Save location**. **Remove pin**
  clears the coordinates, not the place name. There is no external place lookup.
- **Heritage → Birthdays** lists people marked **Living** with complete birth
  dates in the selected time window. February 29 birthdays are shown on February
  28 in non-leap years. **Download calendar** creates an `.ics` file for the people
  shown, with yearly recurring events. Import it into your calendar app; it
  isn't a live subscription.

## Undo and backups

| Situation                                                                            | What to use                                                                                                                                                                                                                                                                                                            |
| ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| You just confirmed the wrong import                                                  | Choose **Undo import** on the success panel before making any more edits.                                                                                                                                                                                                                                              |
| You need to undo a recent edit, deletion, merge, or import                           | In **History → Recent changes**, find the entry and choose **Review restore**. Review the row counts, then choose **Restore entire family** or **Restore just this profile edit** when offered. Whole-family recovery replaces later edits too. The restore is itself recorded. History retains the latest 25 changes. |
| You need a durable copy, a move to another machine, or recovery after a disk failure | In **History → Complete backups**, choose **Create backup** and download the resulting SQLite file. Store it somewhere separate and private. See [restore a complete backup](operations.md#restore-a-complete-backup).                                                                                                 |
| You want a spreadsheet or a file for another genealogy app                           | Use **Import → Export** and pick XLSM, XLSX, CSV, or GEDCOM. These files are **not** complete backups. They omit attachment files, citations, saved place coordinates, and history.                                                                                                                                    |

Charts, spreadsheets, calendars, and backups can all expose private details
about living relatives. Review and share only what the recipient needs.

## Keyboard shortcuts

| Shortcut                               | Action                                               |
| -------------------------------------- | ---------------------------------------------------- |
| `⌘K` / `Ctrl+K`, or `/` outside a form | Open the command palette.                            |
| `?`                                    | Show shortcuts available on the current page.        |
| `1`–`7`                                | Switch Studio views.                                 |
| `T` / `P` / `G`                        | Open the selected person in Tree / Pedigree / Graph. |
| `F` / `E` / `R`                        | Focus the selection / edit it / open Relate.         |
| `↑` / `Shift+↑` / `↓`                  | Select the recorded father / mother / first child.   |
| `[` / `]`                              | Decrease / increase Studio tree depth.               |
| `Esc`                                  | Close the Studio inspector.                          |

Most single-key shortcuts don't fire while you're typing in a form field.
