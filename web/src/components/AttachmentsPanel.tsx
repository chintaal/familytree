import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Attachment } from "@ft/shared";
import { api } from "../lib/api.ts";
import { MutationError, QueryError } from "./QueryState.tsx";

export function AttachmentsPanel({ pid }: { pid: string }) {
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const query = useQuery({
    queryKey: ["attachments", pid],
    queryFn: () => api.attachments(pid),
  });
  const [file, setFile] = useState<File | null>(null),
    [caption, setCaption] = useState("");
  const upload = useMutation({
    mutationFn: () => api.upload(pid, file!, caption),
    onSuccess: () => {
      if (input.current) input.current.value = "";
      setFile(null);
      setCaption("");
      qc.invalidateQueries();
    },
  });
  return (
    <section className="card section-stack no-print">
      <h2>Photos & documents</h2>
      <p className="muted">
        Keep family photos and source documents with this person. Up to 10 MB per file.
      </p>
      <form
        className="form-row"
        onSubmit={(e) => {
          e.preventDefault();
          if (file) upload.mutate();
        }}
      >
        <label className="field">
          <span>File</span>
          <input
            ref={input}
            type="file"
            accept=".png,.jpg,.jpeg,.webp,.pdf,.txt,.docx"
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              upload.reset();
            }}
          />
        </label>
        <label className="field grow">
          <span>Caption</span>
          <input
            className="input"
            value={caption}
            maxLength={2000}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Who, when, where, or source"
          />
        </label>
        <button className="btn btn-primary" disabled={!file || upload.isPending}>
          {upload.isPending ? "Uploading…" : "Attach file"}
        </button>
      </form>
      <MutationError error={upload.error} />
      {query.isError ? (
        <QueryError error={query.error} retry={() => query.refetch()} />
      ) : query.isPending ? (
        <p role="status">Loading files…</p>
      ) : query.data.length === 0 ? (
        <p className="muted">No files attached yet.</p>
      ) : (
        <div className="attachment-grid">
          {query.data.map((a) => (
            <AttachmentCard key={a.id} item={a} />
          ))}
        </div>
      )}
    </section>
  );
}
function AttachmentCard({ item }: { item: Attachment }) {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false),
    [caption, setCaption] = useState(item.caption);
  const save = useMutation({
    mutationFn: () => api.caption(item.id, caption),
    onSuccess: () => {
      qc.invalidateQueries();
      setEditing(false);
    },
  });
  const remove = useMutation({
    mutationFn: () => api.removeAttachment(item.id),
    onSuccess: () => qc.invalidateQueries(),
  });
  return (
    <article className="card attachment-card">
      {item.mime.startsWith("image/") && (
        <a href={api.fileUrl(item.id)}>
          <img
            loading="lazy"
            src={api.fileUrl(item.id, true)}
            alt={item.caption || item.filename}
          />
        </a>
      )}
      <a href={api.fileUrl(item.id)} className="text-link">
        Download {item.filename}
      </a>
      <small className="muted">
        {(item.size / 1024).toFixed(1)} KB · {new Date(item.createdAt).toLocaleDateString()}
      </small>
      {editing ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <textarea
            className="input"
            aria-label="Attachment caption"
            maxLength={2000}
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
          />
          <button className="btn btn-sm" disabled={save.isPending}>
            Save caption
          </button>
          <button className="btn btn-sm" type="button" onClick={() => setEditing(false)}>
            Cancel
          </button>
        </form>
      ) : (
        <p style={{ whiteSpace: "pre-wrap" }}>{item.caption || "No caption"}</p>
      )}
      <div className="form-row">
        <button
          className="btn btn-sm"
          onClick={() => {
            setCaption(item.caption);
            setEditing(true);
          }}
        >
          Edit caption
        </button>
        <button
          className="btn btn-sm btn-danger"
          disabled={remove.isPending}
          onClick={() => {
            if (confirm(`Remove ${item.filename}? You can restore it from History.`))
              remove.mutate();
          }}
        >
          Remove
        </button>
      </div>
      <MutationError error={save.error || remove.error} />
    </article>
  );
}
