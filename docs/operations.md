# Family Tree operations guide

Run Family Tree as a private, local workspace. One server process owns the SQLite
database. There are no user accounts, built-in login, or per-person access controls.
Keep the default loopback binding unless you have a separate, trusted access
boundary for both the UI and the API. Don't publish the unauthenticated service
directly to a network or the internet.

## Install and start

1. Install **Node.js 24 or 26** and **pnpm 11.5.2**. If needed, install pnpm
   with `npm install --global pnpm@11.5.2`.
2. Open a terminal in the repository root (the folder containing `package.json`).
3. Install dependencies and build:

   ```sh
   pnpm install --frozen-lockfile
   pnpm build
   ```

4. Run `pnpm start` and open [http://localhost:8787](http://localhost:8787).
   Keep the server running while using the app; `Ctrl+C` in the terminal stops it.

The default database is `data/familytree.sqlite` in the repository. If there is
no database yet, it starts empty. To bring in a family, use the browser's
[import preview](user-guide.md#start-a-family), not an unreviewed replacement.
The repository's bundled workbook is not automatically imported.

Contributors can use `pnpm dev` instead, with the UI at
[http://localhost:5173](http://localhost:5173) and the API on port 8787. Don't
start a second server against the same database. See [Development](development.md)
for the contributor workflow.

## Configure the local instance

Optionally copy `.env.example` to `.env` in the repository root and edit the
values. Shell environment variables take precedence. Restart the processes after
changing configuration.

| Setting              | Default                                                 | Purpose                                                                                                                                                                |
| -------------------- | ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `FT_DB_PATH`         | `data/familytree.sqlite`                                | SQLite file. Relative paths resolve from the repository root. Use a persistent local path for real records. `:memory:` is temporary and loses all changes at shutdown. |
| `HOST`               | `127.0.0.1`                                             | API bind address. Keep this for local use.                                                                                                                             |
| `PORT`               | `8787`                                                  | API port, production browser port, and development proxy target.                                                                                                       |
| `FT_BACKUP_DIR`      | `backups/` beside the SQLite file                       | Folder where backups are created and listed by the app. A relative override is resolved from the repository root.                                                      |
| `FT_ALLOWED_ORIGINS` | Localhost and `127.0.0.1` on the API port and port 5173 | Comma-separated additional browser origins, with scheme and port where applicable. This is request filtering, not authentication. Keep it unset for the default setup. |

Switching the database path doesn't move existing records. A wrong path can
make the app look empty because it opens a different file. For another database
or for practice restores, prefer an explicit absolute path and verify the
destination before any write.

## Review a change before restoring it

In **History → Recent changes**, select **Review restore**. The preview compares the current family with the snapshot immediately before that change. For each affected table, **Add**, **Remove** and **Change** count rows in the direction the restore will apply. Expand **Affected people** to read up to 25 affected PIDs and the current and restored values for changes to built-in fields. Original attachment content is kept in the blob store. The preview counts changes to its catalog references.

- **Restore entire family** reinstates the selected before-state, including changes to other people since then. This is also how to recover deleted people, relationships, sources or a replaced family.
- **Restore just this profile edit** appears when the selected change affected one existing person's simple fields. Review each current and previous value. Eligible fields are name, gender, branch, living or identity status, sibling number, sort order and comment. The operation updates just those columns and keeps later edits to other fields or people.
- The individual option requires the current affected values to match the result of that edit. A change involving a linked record, cited claim, multiple people, or a later import, whole-family restoration, merge or deletion can require whole-family recovery. The preview explains why.
- A write or server restart invalidates a review. Reopen **Review restore** to see the current differences. Both restore actions create a new undoable history entry. Changes beyond the retained 25 entries require a backup.

## Create and keep backups

1. While the app is running, open **History → Complete backups** and choose
   **Create backup**. Or, from the repository root with the app stopped, run
   `pnpm backup` and note the printed path.
2. Download or copy the backup to separate, private storage. Do not rely only on
   the default backup folder next to the live database; both could be lost with
   the same disk.
3. Keep a dated copy before a major import, an upgrade, or a move. Periodically
   confirm a backup can be opened by restoring it into a separate database.

A complete SQLite backup includes people, partner records, photos and documents,
sources and citations, saved map coordinates, any stored workbook template, and
retained edit history. It does not include your `.env`, downloaded files, or
browser preferences. The app does not encrypt backups; protect them like the
original family records. Removing a record from the live family does not remove
it from older backups or retained history.

Spreadsheet and GEDCOM exports are useful for interchange, not disaster recovery.
Don't copy just the live database file while the app is running: recent writes
can still be in SQLite's write-ahead log (WAL). Use **Create backup** instead.

## Restore a complete backup

**A restore replaces the configured database.** Keep the backup source file
separate from the destination. If you only need to undo a recent edit, see
[History](user-guide.md#undo-and-backups) first.

1. Stop the app and any other process using the destination database. Check
   `FT_DB_PATH` in your shell and `.env`. If moving to a new machine, install and
   build the app there, then copy the backup to a private location on that machine.
2. From the repository root, run the following with the absolute path of a
   complete SQLite backup (not an XLSM, CSV, or GEDCOM export):

   ```sh
   pnpm restore "/absolute/path/to/familytree-backup.sqlite"
   ```

3. Check the destination printed on success. Start the app again and verify the
   people count, a known profile, and its attachments or citations. For a move,
   keep the original copy until you've verified the new instance.

The restore command validates and, when necessary, upgrades a staged copy. It
doesn't change the source backup. If the destination already exists, the command
makes a `familytree-before-restore-*.sqlite` copy in the backup folder before
installing the replacement. A backup made by a newer, unsupported schema version
requires a compatible app version. To rehearse without touching the live family,
set `FT_DB_PATH` to a different absolute database path in an existing private
directory for **both** `restore` and the subsequent `start`.

## Troubleshooting

| Symptom                               | What to check                                                                                                                                                                    |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Browser can't connect                 | Leave `pnpm start` running and check the printed address. If the port is occupied, stop the other service or set a different `PORT`.                                             |
| The API responds but the UI does not  | Run `pnpm build` and then `pnpm start`. For diagnosis, open `http://localhost:8787/api/health` (substitute your port); it should return JSON with `ok` and a person count.       |
| The people count is unexpectedly zero | Check `FT_DB_PATH`, any shell override, and the port. A new database is empty; don't overwrite an existing family just to fix a path mix-up.                                     |
| “Database is in use”                  | Stop the server owning that database before running CLI import, restore, or another server. Don't remove its lock or WAL files.                                                  |
| Import preview is out of date         | Preview the file again with the intended mode. Edits, a server restart, or a changed file can invalidate the preview.                                                            |
| Attachment upload fails               | Check that the file is nonempty, in a [supported format](user-guide.md#partners-files-and-evidence), and within the 10 MB limit.                                                 |
| Backup creation or restore fails      | Check available disk space, read/write access, the configured destination, and that the source is a compatible complete backup. Retain the original files while troubleshooting. |

See [development troubleshooting](development.md#troubleshooting) for Node,
Vite, and build issues.
