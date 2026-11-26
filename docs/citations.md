# Genealogy sources and citations

Open **Sources & citations** on a person's profile. Create a reusable source with
a title, optional details, and an optional link to a file already attached to
that profile. The file is referenced by ID, not copied. Find or edit shared
sources in **Source library** on any profile.

Add a citation to a recorded birth date, birth place, father link, or mother link.
Choose a source and optionally add a locator (such as a page, entry, or image
number) and a note. Multiple citations can support the same claim, and one
source can support claims across profiles. Edit or remove a citation without
changing its source. Editing a shared source updates how it appears everywhere.

| Change                                                       | What happens to the evidence                                                                                                                                                                                        |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Edit or clear a cited value, including a CSV/XLSX add/update | Citations for that value are unlinked; unrelated citations and sources stay.                                                                                                                                        |
| Merge people                                                 | Citations for matching or retained values follow the surviving person. Citations for parent links redirected to the kept identity follow those links. Citations for discarded values are removed, but sources stay. |
| Delete a person                                              | That person's citations and citations for any cleared links to that person are removed. Reusable sources stay.                                                                                                      |
| Delete a linked attachment                                   | The source loses its attachment link but keeps its metadata and citations.                                                                                                                                          |
| Delete a source                                              | Its citations are removed from all profiles. The linked attachment, if any, stays.                                                                                                                                  |
| Replace the family                                           | Sources and citations are cleared, even when incoming person IDs match. Undo restores the old family and its evidence.                                                                                              |

Changes and automatic unlinks are recorded together in **History & backups**.
History restores the whole family state, not just the selected citation. A
pre-citation snapshot restores an evidence-free state; that restore can itself
be undone using its new History entry.

Sources and citations stay local. XLSM, XLSX, CSV, and GEDCOM transfers do not
carry them. Use **Create backup** for a complete SQLite copy, including
citations, sources, attachment links and bytes, and retained history. See
[operations](operations.md#create-and-keep-backups) for backup and restore instructions.
