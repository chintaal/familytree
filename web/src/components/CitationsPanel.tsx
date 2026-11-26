import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CitationView, CitedClaim, GenealogySource, PersonView } from "@ft/shared";
import { api } from "../lib/api.ts";
import { MutationError, QueryError } from "./QueryState.tsx";

const CLAIMS: Record<CitedClaim, string> = {
  dob: "Birth date",
  place: "Birth place",
  fatherPid: "Father link",
  motherPid: "Mother link",
};

function claimOptions(person: PersonView) {
  return (Object.keys(CLAIMS) as CitedClaim[]).flatMap((claim) => {
    const value = person[claim];
    if (!value) return [];
    const display =
      claim === "fatherPid" ? person.fatherName : claim === "motherPid" ? person.motherName : value;
    return [{ claim, value, label: `${CLAIMS[claim]}: ${display ?? value}` }];
  });
}

export function CitationsPanel({ person }: { person: PersonView }) {
  const qc = useQueryClient();
  const { pid } = person;
  const sources = useQuery({ queryKey: ["sources"], queryFn: api.sources });
  const citations = useQuery({ queryKey: ["citations", pid], queryFn: () => api.citations(pid) });
  const [sourceId, selectSource] = useState("");
  const [sourceEditor, editSource] = useState<"new" | GenealogySource | null>(null);
  const [citationEditor, editCitation] = useState<"new" | CitationView | null>(null);
  const [sourceListOpen, setSourceListOpen] = useState(false);
  const removeSource = useMutation({
    mutationFn: api.removeSource,
    onSuccess: async () => {
      selectSource("");
      await qc.invalidateQueries();
    },
  });
  const removeCitation = useMutation({
    mutationFn: (id: string) => api.removeCitation(pid, id),
    onSuccess: () => qc.invalidateQueries(),
  });
  const claimList = claimOptions(person);
  const current = sources.data?.find((source) => source.id === sourceId);

  return (
    <section className="card section-stack no-print">
      <h2>Sources & citations</h2>
      <p className="muted">
        Cite a birth date, birth place, or parent link from a reusable source. Changing a claim
        unlinks its citations.
      </p>
      {sources.isError && <QueryError error={sources.error} retry={() => sources.refetch()} />}
      {citations.isError && (
        <QueryError error={citations.error} retry={() => citations.refetch()} />
      )}
      {(sources.isPending || citations.isPending) && <p role="status">Loading citations…</p>}
      {citations.data?.length === 0 && <p className="muted">No citations recorded yet.</p>}
      {citations.data?.map((item) => {
        const claim = claimList.find((c) => c.claim === item.claim && c.value === item.claimValue);
        if (!claim) return null;
        const source = sources.data?.find((source) => source.id === item.sourceId);
        return (
          <article className="card section-stack" key={item.id}>
            <strong>{claim.label}</strong>
            <div>
              {source?.title ?? "Source"}
              {item.locator && ` · ${item.locator}`}
            </div>
            {item.note && <div style={{ whiteSpace: "pre-wrap" }}>{item.note}</div>}
            {source?.attachmentId && (
              <a className="text-link" href={api.fileUrl(source.attachmentId)}>
                Download source attachment
              </a>
            )}
            <div className="form-row">
              <button className="btn btn-sm" onClick={() => editCitation(item)}>
                Edit citation
              </button>
              <button
                className="btn btn-sm btn-danger"
                disabled={removeCitation.isPending}
                onClick={() => {
                  if (!confirm("Remove this citation? The source will be kept.")) return;
                  editCitation(null);
                  removeCitation.mutate(item.id);
                }}
              >
                Remove citation
              </button>
            </div>
          </article>
        );
      })}
      <MutationError error={removeCitation.error} />
      {sources.data && (
        <>
          <div className="form-row">
            <button
              className="btn"
              disabled={!claimList.length || !sources.data.length}
              onClick={() => editCitation("new")}
            >
              Add citation
            </button>
            <button className="btn" onClick={() => editSource("new")}>
              New source
            </button>
            <button
              className="btn"
              aria-expanded={sourceListOpen}
              onClick={() => setSourceListOpen(!sourceListOpen)}
            >
              Source library
            </button>
          </div>
          {!claimList.length && (
            <p className="muted">Record a birth detail or parent link before adding a citation.</p>
          )}
          {!!claimList.length && !sources.data.length && (
            <p className="muted">Create a source before adding a citation.</p>
          )}
          {citationEditor && (
            <CitationForm
              key={citationEditor === "new" ? "new" : citationEditor.id}
              pid={pid}
              claims={claimList}
              sources={sources.data}
              item={citationEditor === "new" ? undefined : citationEditor}
              preferredSource={sourceId}
              close={() => editCitation(null)}
            />
          )}
          {sourceListOpen && (
            <div className="section-stack">
              <label className="field">
                <span>Library source</span>
                <select
                  className="input"
                  value={current?.id ?? ""}
                  onChange={(e) => selectSource(e.target.value)}
                >
                  <option value="">Choose a source</option>
                  {sources.data.map((source) => (
                    <option key={source.id} value={source.id}>
                      {source.title}
                    </option>
                  ))}
                </select>
              </label>
              {current && (
                <>
                  {current.details && (
                    <div style={{ whiteSpace: "pre-wrap" }}>{current.details}</div>
                  )}
                  {current.attachmentId && (
                    <a className="text-link" href={api.fileUrl(current.attachmentId)}>
                      Download attachment
                    </a>
                  )}
                  <div className="form-row">
                    <button className="btn btn-sm" onClick={() => editSource(current)}>
                      Edit source
                    </button>
                    <button
                      className="btn btn-sm btn-danger"
                      disabled={removeSource.isPending}
                      onClick={() => {
                        if (
                          !confirm(
                            `Remove “${current.title}” and all its citations across profiles? Any attachment will be kept.`,
                          )
                        )
                          return;
                        editSource(null);
                        removeSource.mutate(current.id);
                      }}
                    >
                      Remove source
                    </button>
                  </div>
                </>
              )}
              <MutationError error={removeSource.error} />
            </div>
          )}
          {sourceEditor && (
            <SourceForm
              key={sourceEditor === "new" ? "new" : sourceEditor.id}
              pid={pid}
              item={sourceEditor === "new" ? undefined : sourceEditor}
              close={() => editSource(null)}
              saved={(id) => {
                selectSource(id);
                setSourceListOpen(true);
                editSource(null);
              }}
            />
          )}
        </>
      )}
    </section>
  );
}

function SourceForm({
  pid,
  item,
  close,
  saved,
}: {
  pid: string;
  item?: GenealogySource;
  close: () => void;
  saved: (id: string) => void;
}) {
  const qc = useQueryClient();
  const attachments = useQuery({
    queryKey: ["attachments", pid],
    queryFn: () => api.attachments(pid),
  });
  const [title, setTitle] = useState(item?.title ?? "");
  const [details, setDetails] = useState(item?.details ?? "");
  const [attachmentId, setAttachmentId] = useState(item?.attachmentId ?? "");
  const save = useMutation({
    mutationFn: () =>
      api.saveSource({ title, details, attachmentId: attachmentId || null }, item?.id),
    onSuccess: async (source) => {
      await qc.invalidateQueries();
      saved(source.id);
    },
  });
  return (
    <form
      className="card section-stack"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <strong>{item ? "Edit shared source" : "New reusable source"}</strong>
      <label className="field">
        <span>Source title</span>
        <input
          className="input"
          required
          maxLength={500}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </label>
      <label className="field">
        <span>Source details</span>
        <textarea
          className="input"
          maxLength={4000}
          value={details}
          onChange={(e) => setDetails(e.target.value)}
        />
      </label>
      <label className="field">
        <span>Source attachment (optional)</span>
        <select
          className="input"
          value={attachmentId}
          onChange={(e) => setAttachmentId(e.target.value)}
        >
          <option value="">None</option>
          {item?.attachmentId && !attachments.data?.some((a) => a.id === item.attachmentId) && (
            <option value={item.attachmentId}>Keep linked attachment</option>
          )}
          {attachments.data?.map((a) => (
            <option key={a.id} value={a.id}>
              {a.filename}
            </option>
          ))}
        </select>
      </label>
      {attachments.isError && (
        <QueryError error={attachments.error} retry={() => attachments.refetch()} />
      )}
      <div className="form-row">
        <button className="btn btn-primary" disabled={save.isPending || !title.trim()}>
          Save source
        </button>
        <button className="btn" type="button" disabled={save.isPending} onClick={close}>
          Cancel
        </button>
      </div>
      <MutationError error={save.error} />
    </form>
  );
}

function CitationForm({
  pid,
  claims,
  sources,
  item,
  preferredSource,
  close,
}: {
  pid: string;
  claims: ReturnType<typeof claimOptions>;
  sources: GenealogySource[];
  item?: CitationView;
  preferredSource: string;
  close: () => void;
}) {
  const qc = useQueryClient();
  const [claim, setClaim] = useState(() =>
    item ? claims.find((c) => c.claim === item.claim && c.value === item.claimValue) : claims[0],
  );
  const [sourceId, setSourceId] = useState(
    item?.sourceId ?? (preferredSource || sources[0]?.id || ""),
  );
  const [locator, setLocator] = useState(item?.locator ?? "");
  const [note, setNote] = useState(item?.note ?? "");
  const save = useMutation({
    mutationFn: () =>
      api.saveCitation(
        pid,
        { claim: claim!.claim, claimValue: claim!.value, sourceId, locator, note },
        item?.id,
      ),
    onSuccess: async () => {
      await qc.invalidateQueries();
      close();
    },
  });
  const currentClaim = claims.find((c) => c.claim === claim?.claim && c.value === claim.value);
  return (
    <form
      className="card section-stack"
      onSubmit={(e) => {
        e.preventDefault();
        if (currentClaim) save.mutate();
      }}
    >
      <strong>{item ? "Edit citation" : "New citation"}</strong>
      <label className="field">
        <span>Claim</span>
        <select
          className="input"
          value={currentClaim?.claim ?? ""}
          onChange={(e) => setClaim(claims.find((c) => c.claim === e.target.value))}
        >
          <option value="" disabled>
            Choose a current claim
          </option>
          {claims.map((c) => (
            <option key={c.claim} value={c.claim}>
              {c.label}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>Citation source</span>
        <select
          className="input"
          required
          value={sources.some((s) => s.id === sourceId) ? sourceId : ""}
          onChange={(e) => setSourceId(e.target.value)}
        >
          <option value="">Choose a source</option>
          {sources.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>Locator (page, entry, or image)</span>
        <input
          className="input"
          maxLength={500}
          value={locator}
          onChange={(e) => setLocator(e.target.value)}
        />
      </label>
      <label className="field">
        <span>Citation note</span>
        <textarea
          className="input"
          maxLength={4000}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </label>
      <div className="form-row">
        <button
          className="btn btn-primary"
          disabled={!currentClaim || !sources.some((s) => s.id === sourceId) || save.isPending}
        >
          Save citation
        </button>
        <button className="btn" type="button" disabled={save.isPending} onClick={close}>
          Cancel
        </button>
      </div>
      <MutationError error={save.error} />
    </form>
  );
}
