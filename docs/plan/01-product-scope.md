## Product scope

**Who this serves.** A family historian maintains one family archive on a computer they control. They may start with one remembered name, a box of photographs or an inherited workbook. A relative sitting beside them should be able to find someone, understand how they are related, and tell which information comes from a record and which comes from a recollection.

**Proposed M1 outcome.** From the home screen, add the first person or preview an import. Open a profile, record a family-specific fact, attach a photograph and distinguish it from a document. Move from that profile to a parent, child or chart, then return to the same record. Recover the family after an erroneous edit. The release sequence at the end of this plan assigns later features their own acceptance tests.

### Four journeys that determine priorities

| Starting question                 | Shortest useful path                                                                                   | Evidence that it works                                                                                                 |
| --------------------------------- | ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| Where does this person belong?    | Search by name or PID → disambiguate using dates, place and relatives → profile → focused pedigree     | Two people with the same name lead to distinct profiles. Reopening a chart URL restores its focus.                     |
| What do we know about their life? | Profile → recorded facts → events and citations → original record or photograph                        | Partial dates keep their precision. Unrecorded information stays distinguishable from an explicit “No.”                |
| How are we related?               | Select two people → read the relationship and intermediate people → inspect the same path on the chart | A plain-language path handles multiple partners, disconnected people and repeated ancestors.                           |
| Can I preserve this work?         | Review import changes → confirm → inspect History → restore an owned backup on another instance        | Stable PIDs, local-only material, original workbook package and undo history survive the documented preservation path. |

### Starting point

The current repository already has a working Hono API, SQLite store, React application and seven Studio views. The family model includes parent pointers, multiple partner records, a birth timeline, offline place pins, birthdays, relative and cousin searches, duplicates, quality reports, citations on four facts, attachment files, chart export, undo and complete backups. The included XLSM is a workbook fidelity fixture. Tests use synthetic families or disposable copies.

Build on the existing single-user, single-server deployment. The first release keeps working without an account, external geocoder, font service or media host. Treat a full SQLite backup as private family material. M6 proposes reviewed, redacted file exports. Hosted read-only sharing, accounts, collaborative editing and automated identity matching would each need a separate product decision.

### Scope priorities

1. **Capture and retrieve.** Fast first-person entry, visible family links, typed custom facts, legible profiles and a usable photo viewer. Ship in small changes that also preserve the archive.
2. **Represent evidence accurately.** Repeatable names, events and places, uncertain dates, richer relationships, reusable sources and claim-level citations. Keep conflicting testimony inspectable.
3. **Explore at different scales.** A readable list for thousands of records, a focused explanation for one relationship, a browsable album and printable trees. Use each surface for a specific question.
4. **Exchange and preserve.** Advertise exactly what each export carries, provide a reviewed change set for imports, measure large-tree behavior, and rehearse backup recovery before expansion.

A suggested historical fact, inferred relationship or machine-generated caption enters the archive only through an explicit human edit. Person identity uses stable PIDs across renames and imports. Family relationships come from recorded links. Names, household membership, photographs and surnames alone do not establish a parent link.
