import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api.ts";
import { MutationError, QueryError } from "../components/QueryState.tsx";

export function HistoryPage() {
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ["history"], queryFn: api.history });
  const backups = useQuery({ queryKey: ["backups"], queryFn: api.backups });
  const restore = useMutation({
    mutationFn: api.restore,
    onSuccess: () => qc.invalidateQueries(),
  });
  const backup = useMutation({
    mutationFn: api.backup,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["backups"] }),
  });
  return (
    <div className="page-stack" style={{ maxWidth: 980 }}>
      <h1>History & backups</h1>
      <section className="card section-stack">
        <div className="section-heading">
          <h2>Recent changes</h2>
          <button className="btn btn-sm" onClick={() => query.refetch()}>
            Refresh
          </button>
        </div>
        <p className="muted">
          The last 25 changes are retained. Restoring returns the whole family to its state just
          before that change, including photos and documents. The restore itself is saved, so it can
          also be undone.
        </p>
        <MutationError error={restore.error} />
        {restore.isSuccess && (
          <p className="notice" role="status">
            Family state restored. All views have been refreshed.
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
                  disabled={restore.isPending}
                  onClick={() => {
                    if (
                      confirm(
                        `Restore the entire family to just before “${entry.summary}”? Later edits will be replaced. This restore can be undone.`,
                      )
                    )
                      restore.mutate(entry.id);
                  }}
                >
                  Restore before
                </button>
              </li>
            ))}
          </ol>
        )}
      </section>
      <section className="card section-stack">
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
