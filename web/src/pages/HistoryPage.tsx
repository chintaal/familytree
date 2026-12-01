import { useEffect, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api.ts";
import { MutationError, QueryError } from "../components/QueryState.tsx";
import { PageHeading } from "../components/icons.tsx";

export function HistoryPage() {
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ["history"], queryFn: api.history });
  const backups = useQuery({ queryKey: ["backups"], queryFn: api.backups });
  const inspect = useMutation({ mutationFn: api.previewRestore });
  const previewHeading = useRef<HTMLHeadingElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (inspect.data) previewHeading.current?.focus();
  }, [inspect.data]);
  const restore = useMutation({
    mutationFn: api.restore,
    onSuccess: () => {
      inspect.reset();
      return qc.invalidateQueries();
    },
  });
  const backup = useMutation({
    mutationFn: api.backup,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["backups"] }),
  });
  return (
    <div className="page-stack history-layout" style={{ maxWidth: 1200 }}>
      <PageHeading name="history">History & backups</PageHeading>
      <a className="btn history-jump" href="#complete-backups">
        Go to backups
      </a>
      <section className="card section-stack">
        <div className="section-heading">
          <h2>Recent changes</h2>
          <button className="btn btn-sm" onClick={() => query.refetch()}>
            Refresh
          </button>
        </div>
        <p className="muted">
          Review up to 25 changes. Compare the whole archive or recover one eligible profile edit.
          Every restore creates a history entry.
        </p>
        <MutationError error={restore.error || inspect.error} />
        {inspect.data && (
          <div className="section-stack notice" aria-label="Restore preview">
            <h3 ref={previewHeading} tabIndex={-1}>
              Review change #{inspect.data.id}
            </h3>
            <p>
              Restoring the family replaces later changes. The table compares the current archive
              with its state before this change.
            </p>
            {inspect.data.tables.length ? (
              <table>
                <thead>
                  <tr>
                    <th>Records</th>
                    <th>Add</th>
                    <th>Remove</th>
                    <th>Change</th>
                  </tr>
                </thead>
                <tbody>
                  {inspect.data.tables.map((row) => (
                    <tr key={row.table}>
                      <th scope="row">{row.table.replaceAll("_", " ")}</th>
                      <td>{row.add}</td>
                      <td>{row.remove}</td>
                      <td>{row.change}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p>The family already matches this state.</p>
            )}
            {inspect.data.people.length > 0 && (
              <details>
                <summary>Affected people (up to 25 shown)</summary>
                <ul>
                  {inspect.data.people.map((person) => (
                    <li key={person.pid}>
                      <strong>
                        {person.action} {person.name} · {person.pid}
                      </strong>
                      {person.fields.length > 0 && (
                        <ul>
                          {person.fields.map((field) => (
                            <li key={field.label}>
                              {field.label}: {field.current} → {field.restored}
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  ))}
                </ul>
              </details>
            )}
            <button
              className="btn"
              disabled={restore.isPending || !inspect.data.tables.length}
              onClick={() =>
                restore.mutate({
                  id: inspect.data!.id,
                  token: inspect.data!.token,
                  scope: "family",
                })
              }
            >
              Restore entire family
            </button>
            {inspect.data.personUndo ? (
              <>
                <h3>Recover only {inspect.data.personUndo.pid}</h3>
                <ul>
                  {inspect.data.personUndo.fields.map((field) => (
                    <li key={field.label}>
                      {field.label}: {field.current} → {field.previous}
                    </li>
                  ))}
                </ul>
                <button
                  className="btn btn-primary"
                  disabled={restore.isPending}
                  onClick={() =>
                    restore.mutate({
                      id: inspect.data!.id,
                      token: inspect.data!.token,
                      scope: "person",
                    })
                  }
                >
                  Restore just this profile edit
                </button>
              </>
            ) : (
              <p>Individual recovery unavailable. {inspect.data.personReason}</p>
            )}
            <button
              className="btn btn-sm"
              disabled={restore.isPending}
              onClick={() => {
                inspect.reset();
                restore.reset();
                trigger.current?.focus();
              }}
            >
              Cancel review
            </button>
          </div>
        )}
        {restore.isSuccess && (
          <p className="notice" role="status">
            {restore.variables?.scope === "person"
              ? "Profile edit restored."
              : "Family state restored."}{" "}
            All views have been refreshed.
          </p>
        )}
        {query.isError ? (
          <QueryError error={query.error} retry={() => query.refetch()} />
        ) : query.isPending ? (
          <p>Loading history…</p>
        ) : !query.data.length ? (
          <p className="muted">Changes will appear here after you edit or import family data.</p>
        ) : (
          <ol className="history-list">
            {query.data.map((entry) => (
              <li className="list-row" key={entry.id}>
                <div className="grow">
                  <strong>{entry.summary}</strong>
                  <div className="muted">{new Date(entry.at).toLocaleString()}</div>
                </div>
                <button
                  className="btn btn-sm"
                  disabled={restore.isPending || inspect.isPending}
                  onClick={(e) => {
                    trigger.current = e.currentTarget;
                    restore.reset();
                    inspect.mutate(entry.id);
                  }}
                >
                  Review restore
                </button>
              </li>
            ))}
          </ol>
        )}
      </section>
      <section id="complete-backups" tabIndex={-1} className="card section-stack">
        <div className="section-heading">
          <h2>Complete backups</h2>
          <button
            className="btn btn-primary"
            disabled={backup.isPending}
            onClick={() => backup.mutate()}
          >
            {backup.isPending ? "Creating backup…" : "Create backup"}
          </button>
        </div>
        <p className="muted">
          A complete SQLite backup includes people, partner records, attachments, the Excel template
          and history. Download a copy to another disk for long-term storage. To restore one, stop
          the app and follow the operations guide.
        </p>
        <MutationError error={backup.error} />
        {backups.isError ? (
          <QueryError error={backups.error} retry={() => backups.refetch()} />
        ) : backups.isPending ? (
          <p>Loading backups…</p>
        ) : !backups.data.length ? (
          <p className="muted">No backups yet.</p>
        ) : (
          backups.data.map((b) => (
            <a
              key={b.filename}
              className="list-row text-link"
              href={`/api/backups/${encodeURIComponent(b.filename)}`}
              download
            >
              <span className="grow">{b.filename}</span>
              <small>{(b.size / 1024 / 1024).toFixed(1)} MB · Download</small>
            </a>
          ))
        )}
      </section>
    </div>
  );
}
