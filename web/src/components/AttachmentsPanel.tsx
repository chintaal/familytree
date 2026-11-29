import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText, Images } from "lucide-react";
import { api, photoApi } from "../lib/api.ts";
import { MutationError, QueryError } from "./QueryState.tsx";
import { FileActions, PhotoCollection, usePhotoPortrait } from "./PhotoCollection.tsx";

export function AttachmentsPanel({ pid }: { pid: string }) {
  const qc = useQueryClient();
  const files = useQuery({ queryKey: ["attachments", pid], queryFn: () => api.attachments(pid) });
  const photos = useQuery({ queryKey: ["photos", pid], queryFn: () => photoApi.photos(pid) });
  const portrait = usePhotoPortrait(pid);
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [caption, setCaption] = useState("");
  const upload = useMutation({
    mutationFn: (data: { file: File; caption: string }) => api.upload(pid, data.file, data.caption),
    onSuccess: () => {
      if (input.current) input.current.value = "";
      setFile(null);
      setCaption("");
      qc.invalidateQueries();
    },
  });
  const documents = files.data?.filter((f) => !f.mime.startsWith("image/")) ?? [];
  return (
    <section className="card section-stack no-print" aria-labelledby="photo-heading">
      <div className="section-heading">
        <h2 id="photo-heading" className="profile-section-title">
          <Images size={18} aria-hidden="true" />
          Photos &amp; documents
        </h2>
        <Link className="text-link" to={`/gallery?person=${encodeURIComponent(pid)}`}>
          Family gallery
        </Link>
      </div>
      <form
        className="media-upload"
        onSubmit={(e) => {
          e.preventDefault();
          if (file) upload.mutate({ file, caption });
        }}
      >
        <label className="field">
          <span>File</span>
          <input
            ref={input}
            type="file"
            accept=".png,.jpg,.jpeg,.webp,.pdf,.txt,.docx"
            aria-describedby="file-types"
            disabled={upload.isPending}
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              upload.reset();
            }}
          />
        </label>
        <label className="field">
          <span>Caption</span>
          <input
            className="input"
            value={caption}
            disabled={upload.isPending}
            maxLength={2000}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Who, when, where, or source"
          />
        </label>
        <button className="btn btn-primary" disabled={!file || upload.isPending}>
          {upload.isPending ? "Uploading…" : "Attach file"}
        </button>
        <small className="muted" id="file-types">
          PNG, JPEG, WebP, PDF, TXT or DOCX · Up to 10 MB per file
        </small>
      </form>
      <MutationError error={upload.error} />
      {photos.isError && <QueryError error={photos.error} retry={() => photos.refetch()} />}
      {files.isError && <QueryError error={files.error} retry={() => files.refetch()} />}
      {(photos.isPending || files.isPending) && <p role="status">Loading files…</p>}
      {photos.data && files.data && !photos.data.length && !documents.length && (
        <p className="muted">No files attached yet.</p>
      )}
      {!!photos.data?.length && (
        <>
          <h3 className="media-subheading">
            Photographs <small>{photos.data.length}</small>
          </h3>
          <PhotoCollection photos={photos.data} pid={pid} portrait={portrait.data} />
        </>
      )}
      {!!documents.length && (
        <>
          <h3 className="media-subheading">
            Documents <small>{documents.length}</small>
          </h3>
          <div className="photo-tiles">
            {documents.map((d) => (
              <article className="photo-tile photo-tile-body" key={d.id} aria-label={d.filename}>
                <FileText size={20} aria-hidden="true" />
                <h3>{d.filename}</h3>
                <small className="muted">
                  {(d.size / 1024).toFixed(1)} KB · {new Date(d.createdAt).toLocaleDateString()}
                </small>
                <FileActions item={d} />
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
