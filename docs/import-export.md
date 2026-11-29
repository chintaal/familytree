# Import and export

Use **Import / Export** to move people and family relationships between this
workspace, spreadsheets and genealogy programs. Transfers stay on the local
server. The app does not upload family files to a cloud service.

## Choose how to import

**Add/update records** is for trusted CSV and XLSX tables that use this family's
Person IDs. Exporting a CSV or XLSX first is a good starting point. This mode:

- Adds new IDs and updates existing people by **exact, case-sensitive Person ID**.
  It does not match by name. Verify that matching IDs refer to the same people.
- Requires `Person ID` and `Name` headers. New people need names; existing rows can
  omit names and other values. Empty cells and unknown parent sentinels do not clear
  old values. Use the person editor to clear a value.
- Supports person fields and parent links. Parents can already exist in the family
  or appear anywhere in the file. Partner columns are ignored; use the partner
  editor for those changes. People absent from the file, attachments, saved map
  coordinates, and the original workbook template are preserved. Changing a
  cited value unlinks its citations; sources and citations for unchanged values
  are kept.
- Shows counts, a sample of before/after values, and a downloadable JSON report
  listing all affected IDs, changed field names, and conflicts. Duplicate IDs,
  invalid field values, missing parent references, and newly introduced ancestry
  cycles block the entire update. Fix the file and preview again. An unchanged
  file does not create a history entry.

Both import modes use the same confirmation and immediate undo safeguards. Large
updates are one history entry, not one entry per person.

### Map your own column names

For CSV/XLSX add/update, select **Choose source columns manually** before choosing the file. Each incoming column has a numbered position, a suggested destination if its header is recognized, and a **Skip column** option. Assign one column each to Person ID and Name. Optional destinations are the built-in person fields and parent IDs. Partner records, custom fields, repeatable records and attachments use their own editors. Empty cells still preserve existing values.

Choose **Preview mapped updates**, inspect the changes and expand **Reviewed column mapping**. Duplicate destinations, invalid values and broken parent links block the write. **Edit column mapping** returns to the same file. Confirmation covers the file, mode, exact mapping and database revision. Reassigning a column requires a fresh preview. Original-template replacement and GEDCOM keep their own format-specific readers.

## Review before replacement

1. Select **Replace family**. Choose or drop one `.xlsm`, `.xlsx`, `.csv`, `.ged` or `.gedcom` file, up to
   25 MB. The first upload is a read-only preview.
2. Review the person and partner counts, skipped rows, warnings and sample people.
   The complete warning report can be downloaded as JSON.
3. Tick the confirmation box and select **Import family**. This replaces the
   current family, including existing attachment links, sources, citations, and saved place coordinates.
4. The previous family is retained in **History & backups**. **Undo import** on the
   success panel restores it immediately, including attachments, map coordinates, evidence,
   and the original workbook. If another edit happens first, use History to review
   an explicit restoration instead.

Preview tokens are bound to the file contents, filename, import mode, running server and current
database revision. Changed files, intervening edits or a server restart require a
new preview. Database writes and the history entry are one transaction. A parsing
or write failure leaves the previous family intact. History retains the latest 25
changes; use complete backups for long-term recovery.

## Format coverage

| Format | Import          | Export      | What travels                                                                                                  |
| ------ | --------------- | ----------- | ------------------------------------------------------------------------------------------------------------- |
| XLSM   | Yes             | Yes         | All modeled person fields and partner details; original package, VBA and other sheets retained on export      |
| XLSX   | Yes             | Yes         | Clean `Data` sheet with person fields and partner details, without macros                                     |
| CSV    | Yes             | Yes         | UTF-8 person table with partner details; no workbook formulas or layout                                       |
| GEDCOM | UTF-8 5.5.1 / 7 | UTF-8 5.5.1 | Individuals, families, birth dates, residence, notes and marriage details; app fields retained in custom tags |

These are interchange files. Photos, document bytes, manually assigned map
coordinates, media records, [sources and citations](citations.md), and edit history are outside these formats. Use
**History & backups → Create backup** for a complete SQLite copy, and see
[operations](operations.md#restore-a-complete-backup) for backup restoration.

### Make a limited copy for relatives

In **Import / Export → Share a deceased family register**, choose **Preview restricted copy**. Review the names, birth years, included count and excluded count. Every included row is available in the paged preview. The register includes only people explicitly marked deceased and only the year of an interpretable birth date. An uncertain or missing year stays blank.

**Download restricted CSV** writes the reviewed projection to `deceased-family-register.csv`. The projection excludes people marked living or with unknown status, original IDs, relationships, exact dates, places, coordinates, notes, custom fields, media, filenames, tags, sources, template and history. Spreadsheet-sensitive cell text receives the standard CSV escaping. The server checks the archive revision again before serving the file. The ordinary four export buttons still prepare full interchange copies.

### Excel and CSV columns

Excel reads a sheet named `Data`, or the sole worksheet if the workbook has only
one (such as `Sheet1` in Data Sheet V1.8). Workbooks with multiple sheets must
name the family table `Data`. The first row contains headers; the positions can
change. CSV uses its first record as the header. Header matching ignores case.
`Person ID` and `Name` are required.

| Header         | Meaning                                                                               |
| -------------- | ------------------------------------------------------------------------------------- |
| Sort order     | Optional numerical ordering                                                           |
| Person ID      | Stable ID, up to 100 letters, numbers, underscores or hyphens                         |
| Name           | Display name; a blank name falls back to the ID with a warning                        |
| Gender         | M, F or U; male/female and lowercase variants are normalized                          |
| DOB            | ISO date, partial date or existing approximate-date text                              |
| Fathers PID    | Father's Person ID                                                                    |
| Mother PID     | Mother's Person ID                                                                    |
| Spouse PID     | Primary partner's Person ID                                                           |
| Sibling Number | Optional numerical ordering among siblings                                            |
| Identity       | Yes/No, true/false, 1/0 or blank                                                      |
| Alive          | Yes/No, true/false, 1/0 or blank                                                      |
| Whose side     | Branch label                                                                          |
| Place          | Place text                                                                            |
| Comment        | Notes, including multiline and Unicode text                                           |
| Marriages      | App-generated JSON preserving all partners, primary flags, dates, places and statuses |

Legacy CSV headings such as `PID`, `FatherPID`, `MotherPID`, `SpousePID`,
`SiblingNumber` and `Side` are accepted. Canonical headings take precedence over
aliases. Duplicate source headings are rejected to avoid reading the wrong field.

Blank, `DNA`, `#N/A` and similar reference sentinels become unknown links. Missing
or self-referencing relatives are omitted with a warning. Duplicate IDs keep the
first row and report skipped duplicates. Nonempty rows without an ID are skipped
with a warning. Ancestry cycles and identical father/mother links are flagged for
review rather than silently rewritten. Existing data remains until confirmation.

The V1.8 layout (`Side 1`, `Side 1 Updtd`, `Side 3`) has preallocated Person IDs.
Unused trailing `P` IDs with no person fields or incoming relationships are
reported together as skipped rows. IDs within the populated range and referenced
IDs are kept even when a name is missing. XLSM export keeps the original sheet
name and can reuse a reserved row for a newly added person with that ID. Unused
reservations are cleared in the export so additions can't activate blank records.

Excel serial dates use the workbook's 1900 or 1904 calendar. Numeric years without
a date format stay as years. The parser reads raw numeric cells and original XML
strings so locale conversion, CRLF normalization and `_xHHHH_` decoding do not alter
source text. Leading zeros in text IDs are preserved.

CSV supports commas, semicolons and tabs, standard doubled quotes, and CRLF inside
quoted fields. Export includes a UTF-8 BOM, CRLF record endings and a `FamilyTree
CSV` marker. Formula-like strings are apostrophe-escaped for spreadsheets. The
marker allows this app to reverse its own escaping exactly on re-import; retain it
when editing exported CSVs. Malformed quoting fails validation.

### Workbook fidelity

XLSM export edits the original OpenXML ZIP package rather than rebuilding its
unrelated sheets. Source cells are matched by Person ID. Unchanged formulas and
cell formatting remain; edited source values replace their old formulas. Deleted
and duplicate source rows are removed without shifting retained row addresses.
New source fields and people are added. Derived formulas are copied to added rows
with relative row references adjusted and absolute references retained. Excel is
asked to rebuild calculation dependencies and recalculate on open.

VBA, drawings, styles and non-Data sheet XML stay byte-for-byte unchanged.
This preserves their existing design, including any workbook-specific fixed
ranges or macros. Those authored ranges and macros may need adjustment when the
family grows beyond their original capacity; the app does not execute VBA or
calculate Excel formulas. Excel rendering, macro execution and every third-party
spreadsheet application's behavior are not covered by server round-trip tests.

When no original workbook exists, XLSM export creates a clean workbook containing
the family; it does not attach the repository's unrelated fixture or invent macros.
XLSX export always creates a clean values table. Excel's 32,767-character cell
limit is enforced; CSV/GEDCOM can carry longer notes. Imports are bounded to
50,000 people and 300 columns; XLSX/XLSM ZIP expansion is checked before parsing.

### GEDCOM details

Individuals use generated, collision-free GEDCOM cross-reference IDs; original
Person IDs are retained in `_FT_PERSON` records. `_FT_MARRIAGE` retains partner
flags and statuses and distinguishes parent families from recorded marriages.
The standard INDI/FAM/NAME/SEX/BIRT/RESI/NOTE/MARR fields remain available to other
genealogy programs. Unicode and long notes use bounded CONT/CONC lines. ISO dates
are converted to GEDCOM dates on export and normalized on import where exact.

Other programs may ignore or remove custom tags. This can lose app-only fields
when files pass through those programs. External GEDCOM sources/media and
unsupported records are warned about; this is not an archival import of every
possible GEDCOM extension. Convert non-UTF-8 files before import. Duplicate record
identifiers, invalid nesting and incomplete files without a trailer are rejected.

## HTTP contract

- `POST /api/import/columns` accepts a multipart CSV/XLSX `file` and returns ordered columns, suggested destinations and supported target fields. In update mode, send `mapping` as a JSON array of field keys or `null` for skipped columns on **both** preview and confirmation.
- `GET /api/private-copy/preview` returns the deceased register rows, excluded count, omitted categories and a token. `GET /api/private-copy/download?token=…` downloads the reviewed CSV or returns 409 when stale or empty.
- `POST /api/import`, multipart `file`, `preview=true`, and optional
  `mode=replace|update` (`replace` by default), returns
  `{ filename, format, mode, token, currentPersons, sample, report }` without mutations.
  Update previews also include `report.updates` and bounded `updateAddedSample`
  and `updateSample` lists.
- Repeat with the same `file`, `mode`, `token` and `confirm=true` to apply the
  preview. The report includes `historyId` and `undoToken`. A stale or mode-mismatched
  preview returns 409; blockers and no-op updates return 400.
- `POST /api/import/undo`, JSON `{ historyId, token: undoToken }`, restores the
  preceding family only if no subsequent write occurred.
- `GET /api/export?format=xlsm|xlsx|csv|gedcom` returns an attachment with the proper
  MIME type and a dated filename. `ged` is an alias. Unknown formats return JSON
  400; an empty family returns JSON 409.

CLI import is an explicit replacement command and records the same atomic history
entry. It is not the browser's preview endpoint. Never run it against valuable
data merely as a test.

## Verification

- `pnpm roundtrip`: isolated canonical 2,078-person workbook, comparing every Person
  field, marriage record, sheet list, VBA and retained formula.
- `pnpm --filter @ft/server exec node --test tests/transfers.test.ts`: cross-format
  fidelity, Unicode/CRLF/Excel escapes, 1904 dates, edited/deleted/added records,
  malformed input, read-only preview, stale tokens, full undo and export responses.
- `pnpm exec playwright test e2e/transfers.spec.ts`: browser previews, cancellation,
  same-file retry, replacement, undo, all four downloads, failure messages and
  narrow layouts, and add/update conflict review with undo against an owned temporary database. `FT_E2E_PORT` selects a free
  test port when the default 8799 is occupied.
