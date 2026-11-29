# Local HTTP API

This is the API used by the Family Tree web UI, not a versioned public service.
Paths below are relative to `/api` on `http://localhost:8787` by default.
The API has no built-in authentication; see [Operations](operations.md).

The [route implementations](../server/src/routes/) define validation and
statuses, [`shared/types.ts`](../shared/types.ts) defines the main contracts,
and [`web/src/lib/api.ts`](../web/src/lib/api.ts) shows how the UI calls them.

## Conventions

- Send `Content-Type: application/json` for JSON writes. File uploads use
  `multipart/form-data`; downloads return bytes and a `Content-Disposition`
  header instead of JSON.
- `:pid` is a case-sensitive Person ID. URL-encode path segments and query
  values as needed. Names are not identifiers.
- JSON keys use `camelCase`. A nullable field such as `alive: null` represents
  unknown, not `false`.
- Check the HTTP status before using a response. Errors usually have an
  `error` string; person create/update schema errors return an `error` object
  with `fieldErrors` and `formErrors`. Common statuses are `400` for invalid
  input, `404` for a missing resource, `409` for conflicts or stale previews,
  and `413` for oversized requests.
- Test writes against a separate database. Ordinary person edits do not
  have a dry-run mode.

Read-only examples (substitute existing IDs):

```sh
curl --fail-with-body http://localhost:8787/api/health

curl --fail-with-body --get http://localhost:8787/api/persons \
  --data-urlencode 'q=Example' --data-urlencode 'limit=10'

curl --fail-with-body --get http://localhost:8787/api/relationship \
  --data-urlencode 'from=P0001' --data-urlencode 'to=P0002'
```

## People and genealogy

| Method and path                      | Request and result                                                                                                                                                                                                                                           |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET /health`                        | Returns `{ ok: true, persons }` with the current person count.                                                                                                                                                                                               |
| `GET /meta`                          | Source filename, last import time, person count, and process-local `dataVersion`.                                                                                                                                                                            |
| `GET /persons`                       | `q` searches name or ID. Filters: `gender`, `alive`, `side`, `generation`, `hasChildren`. Boolean queries use `true` or `false`. Searches default to 50 results; `limit` accepts 1–50,000. Without a search or explicit limit, returns all matching records. |
| `GET /persons/:pid`                  | One enriched person, including derived `generation` and `clusterId`.                                                                                                                                                                                         |
| `GET /persons/:pid/relatives`        | Parents, partners, children, and siblings, along with the person.                                                                                                                                                                                            |
| `GET /persons/:pid/rollups`          | Grouped relatives and family summary data.                                                                                                                                                                                                                   |
| `POST /persons`                      | Creates a person with a server-assigned PID; returns the enriched person (`201`).                                                                                                                                                                            |
| `PUT /persons/:pid`                  | Partially updates editable fields; omitted fields are unchanged. Returns the updated enriched person.                                                                                                                                                        |
| `DELETE /persons/:pid`               | Removes the person and associated links. Returns `{ deleted: true }` on success.                                                                                                                                                                             |
| `GET /tree/:pid`                     | Descendants with `depth` 0–15 (default 6).                                                                                                                                                                                                                   |
| `GET /ancestors/:pid`                | Ancestors with `gen` 0–12 (default 6).                                                                                                                                                                                                                       |
| `GET /cousins/:pid`                  | Detected cousins with degree and removal.                                                                                                                                                                                                                    |
| `GET /relationship`                  | Requires `from` and `to` PIDs. Returns the relationship result and a path when found. A valid pair with no known connection is a normal response.                                                                                                            |
| `GET /subtree/:pid/stats`            | Summary statistics for a person's descendants.                                                                                                                                                                                                               |
| `GET /stats`, `GET /quality`         | Family-wide statistics and data quality findings.                                                                                                                                                                                                            |
| `GET /graph`                         | Nodes and edges, optionally filtered by `side`, `cluster`, or `generation`.                                                                                                                                                                                  |
| `GET /clusters`, `GET /person-index` | Connected family summaries, or the list of `{ pid, generation, clusterId }` for all people.                                                                                                                                                                  |

`name` is the only required field on create. Other writable fields are `gender`
(`M`, `F`, `U`), `dob`, `fatherPid`, `motherPid`, `spousePid`, `siblingNumber`,
`identity`, `alive`, `whoseSide`, `place`, and `comment`. Use `null` to clear a
nullable field. Linked people must exist. The server rejects self-links,
identical father and mother links, and ancestry cycles created by the edit.

Example create body for a test instance:

```json
{
  "name": "Alex Example",
  "dob": "1980-04",
  "gender": "U",
  "alive": null,
  "place": "Example Town"
}
```

## Partners, evidence, and attachments

| Method and path                                                   | Request and result                                                                                                                                                                            |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /marriages`                                                  | Lists partner records with branch and cluster context.                                                                                                                                        |
| `POST /marriages`                                                 | Saves an existing pair. Send `partnerA`, `partnerB`, and optionally `isPrimary`, `date`, `place`, and `status` (`married`, `divorced`, `separated`, `widowed`, `unknown`, or `null`).         |
| `DELETE /marriages/:id`                                           | Removes a partner record by numeric ID.                                                                                                                                                       |
| `GET /persons/:pid/attachments`                                   | Lists attachment metadata for a profile.                                                                                                                                                      |
| `POST /persons/:pid/attachments`                                  | Upload `file` and optional `caption`. Accepts PNG, JPEG, WebP, PDF, UTF-8 text, and DOCX, up to 10 MB per file. Returns created metadata (`201`).                                             |
| `GET /attachments/:id/file`                                       | Downloads stored bytes. `inline=1` serves images inline only.                                                                                                                                 |
| `PATCH /attachments/:id`                                          | Updates `{ caption }`.                                                                                                                                                                        |
| `DELETE /attachments/:id`                                         | Removes the attachment and unlinks any sources using it.                                                                                                                                      |
| `GET /sources`, `POST /sources`                                   | List or create sources. Send `title`, optional `details`, and optional `attachmentId` to create.                                                                                              |
| `PUT /sources/:id`, `DELETE /sources/:id`                         | Update with the same body as create, or delete a source and its citations.                                                                                                                    |
| `GET /persons/:pid/citations`                                     | Lists citations and the current values they support.                                                                                                                                          |
| `POST /persons/:pid/citations`, `PUT /persons/:pid/citations/:id` | Send `claim`, `claimValue`, `sourceId`, and optional `locator` and `note`. `claim` is `dob`, `place`, `fatherPid`, or `motherPid`. A value that differs from the current claim returns `409`. |
| `DELETE /persons/:pid/citations/:id`                              | Removes a citation without deleting its source.                                                                                                                                               |

See [Sources and citations](citations.md) for how edits and deletions affect
evidence.

## Heritage

| Method and path  | Request and result                                                                                                                      |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /timeline`  | Births with usable calendar dates, in date order, including partial dates.                                                              |
| `GET /places`    | Recorded place names, their PIDs, and any saved coordinates.                                                                            |
| `PUT /places`    | Saves `{ place, latitude, longitude }` with coordinates in decimal degrees.                                                             |
| `DELETE /places` | Send `{ place }` to clear its coordinates without altering any person's place text.                                                     |
| `GET /birthdays` | Birthdays for living people with full dates. `on` is `YYYY-MM-DD` (defaults to the current UTC date); `days` is 1–366 (defaults to 90). |

## Transfers, merge, and recovery

| Method and path                 | Request and result                                                                                                                                                                                                         |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /import`                  | Multipart preview with `file`, `preview=true`, and optional `mode` (`replace` or `update`); confirm with the same file and mode, `token`, and `confirm=true`. See the [transfer contract](import-export.md#http-contract). |
| `POST /import/undo`             | Send `{ historyId, token }` using the returned `undoToken` as `token`. Works only while the import is the latest change and its token is valid.                                                                            |
| `GET /export`                   | Download using `format=xlsm`, `xlsx`, `csv`, or `gedcom`. Defaults to `xlsm`; `ged` is an alias for `gedcom`.                                                                                                              |
| `POST /merge/preview`           | Send `{ targetPid, sourcePid }`. Returns both people, proposed values, conflicts, reference count, and a token without writing.                                                                                            |
| `POST /merge`                   | Send the same pair, `confirm: true`, the preview `token`, and optional `choices` mapping conflict field names to `"target"` or `"source"`. The target PID survives. Preview again after a write or restart.                |
| `GET /history`                  | Lists up to 25 retained changes.                                                                                                                                                                                           |
| `POST /history/:id/restore`     | First get `/history/:id/preview`. Send its token, `confirm: true` and a scope of `family` or `person`. A stale token returns 409. See [restore review](operations.md#review-a-change-before-restoring-it).                 |
| `GET /backups`, `POST /backups` | List complete SQLite backups, or create one and return its filename (`201`).                                                                                                                                               |
| `GET /backups/:filename`        | Download a listed backup. There is no HTTP endpoint for complete backup restoration; see the [restore procedure](operations.md#restore-a-complete-backup).                                                                 |

Import and merge tokens protect preview consistency, not user identity.
