import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Download, Maximize2, X } from "lucide-react";
import type { Attachment, Photo, Portrait } from "@ft/shared";
import { api, photoApi } from "../lib/api.ts";
import { personUrl } from "../lib/links.ts";
import { MutationError } from "./QueryState.tsx";
import { PhotoEditor } from "./PhotoEditor.tsx";
import "./Photos.css";

export function FileActions({ item, uses }: { item: Attachment; uses?: string }) {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [caption, setCaption] = useState(item.caption);
  const save = useMutation({
    mutationFn: () => api.caption(item.id, caption),
    onSuccess: () => {
      setEditing(false);
      qc.invalidateQueries();
    },
  });
  const remove = useMutation({
    mutationFn: () => api.removeAttachment(item.id),
    onSuccess: () => qc.invalidateQueries(),
  });
  return (
    <>
      {editing ? (
        <form
          className="photo-edit-form"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <label className="field">
            <span>Attachment caption</span>
            <textarea
              className="input"
              value={caption}
              maxLength={2000}
              onChange={(e) => setCaption(e.target.value)}
            />
          </label>
          <div className="form-row">
            <button className="btn btn-sm" disabled={save.isPending}>
              Save caption
            </button>
            <button type="button" className="btn btn-sm" onClick={() => setEditing(false)}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        item.caption && <p className="photo-caption">{item.caption}</p>
      )}
      <div className="file-actions">
        <a
          className="text-link"
          href={api.fileUrl(item.id)}
          aria-label={`Download ${item.filename}`}
        >
          Download
        </a>
        {!editing && (
          <button
            onClick={() => {
              setCaption(item.caption);
              setEditing(true);
            }}
          >
            Edit caption
          </button>
        )}
        <button
          disabled={remove.isPending || save.isPending}
          onClick={() => {
            if (
              confirm(
                `Remove ${item.filename} from the archive?${uses ? "\n" + uses : ""}\nYou can restore it from History.`,
              )
            )
              remove.mutate();
          }}
        >
          Remove
        </button>
      </div>
      <MutationError error={save.error || remove.error} />
    </>
  );
}

function PhotoImage({ photo, reading = false }: { photo: Photo; reading?: boolean }) {
  const [failed, setFailed] = useState(false);
  return failed ? (
    <span className="photo-failed">Preview unavailable for {photo.filename}</span>
  ) : (
    <img
      loading={reading ? "eager" : "lazy"}
      src={photoApi.previewUrl(photo.id, reading)}
      alt={photo.description || photo.caption || photo.title || photo.filename}
      onError={() => setFailed(true)}
    />
  );
}

function uses(photo: Photo) {
  const contexts = [
    `Owner: ${photo.ownerName} (${photo.pid})`,
    ...photo.tags.map((tag) => `Subject: ${tag.name}`),
    ...photo.albums.map((album) => `Album: ${album.title}`),
    ...photo.events.map((event) => `Event: ${event.title}`),
    ...photo.portraits.map((pid) => `Portrait: ${pid}`),
    ...photo.sources.map((title) => `Source: ${title}`),
  ];
  return contexts.join("\n");
}

export function PhotoCollection({
  photos,
  pid,
  portrait,
  limit,
}: {
  photos: Photo[];
  pid?: string;
  portrait?: Portrait | null;
  limit?: number;
}) {
  const [viewId, setViewId] = useState<string | null>(null);
  const index = photos.findIndex((p) => p.id === viewId);
  return (
    <>
      <div className="photo-tiles">
        {photos.slice(0, limit).map((p) => (
          <article key={p.id} className="photo-tile" aria-label={p.filename}>
            <button
              className="photo-thumb"
              aria-label={`View ${p.filename}`}
              onClick={() => setViewId(p.id)}
            >
              <PhotoImage photo={p} />
              <span className="enlarge-icon">
                <Maximize2 size={14} aria-hidden="true" />
              </span>
            </button>
            <div className="photo-tile-body">
              <h3>{p.title || p.filename}</h3>
              {(p.taken || p.place) && (
                <small className="muted">{[p.taken, p.place].filter(Boolean).join(" · ")}</small>
              )}
              <FileActions item={p} uses={uses(p)} />
              <PhotoTools photo={p} pid={pid} portrait={portrait} />
              {pid &&
                (p.pid === pid ||
                  p.tags.some((t) => t.pid === pid && t.status === "identified")) && (
                  <PortraitChoice
                    pid={pid}
                    photoId={p.id}
                    selected={portrait?.attachmentId === p.id}
                  />
                )}
            </div>
          </article>
        ))}
      </div>
      {index >= 0 && (
        <PhotoViewer
          photos={photos}
          index={index}
          select={setViewId}
          close={() => setViewId(null)}
        />
      )}
    </>
  );
}

function PhotoTools(props: { photo: Photo; pid?: string; portrait?: Portrait | null }) {
  const [open, setOpen] = useState(false);
  return (
    <details className="photo-tools" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>Photo details &amp; links</summary>
      {open && <PhotoEditor {...props} />}
    </details>
  );
}

function PortraitChoice({
  pid,
  photoId,
  selected,
}: {
  pid: string;
  photoId: string;
  selected: boolean;
}) {
  const qc = useQueryClient();
  const save = useMutation({
    mutationFn: () => photoApi.setPortrait(pid, selected ? null : photoId, null),
    onSuccess: () => qc.invalidateQueries(),
  });
  return (
    <>
      <button
        className="btn btn-sm portrait-choice"
        aria-pressed={selected}
        onClick={() => save.mutate()}
        disabled={save.isPending}
      >
        {selected ? "Clear portrait" : "Use as portrait"}
      </button>
      <MutationError error={save.error} />
    </>
  );
}

function PhotoViewer({
  photos,
  index,
  select,
  close,
}: {
  photos: Photo[];
  index: number;
  select: (id: string) => void;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const p = photos[index];
  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, []);
  const move = (step: number) => select(photos[(index + photos.length + step) % photos.length].id);
  return (
    <dialog
      className="photo-viewer"
      ref={dialog}
      aria-label="Photo viewer"
      onClose={close}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") {
          e.preventDefault();
          move(-1);
        }
        if (e.key === "ArrowRight") {
          e.preventDefault();
          move(1);
        }
      }}
    >
      <header>
        <small aria-live="polite">
          Photo {index + 1} of {photos.length}
        </small>
        <button className="btn btn-sm" autoFocus onClick={() => dialog.current?.close()}>
          <X size={16} aria-hidden="true" /> Close
        </button>
      </header>
      <div className="viewer-image">
        <div className="viewer-image-frame">
          <PhotoImage key={p.id} photo={p} reading />
          {p.tags
            .filter((t) => t.rect)
            .map((t) => (
              <span
                key={t.id}
                aria-hidden="true"
                className="subject-rect"
                title={t.name}
                style={{
                  left: `${t.rect!.x * 100}%`,
                  top: `${t.rect!.y * 100}%`,
                  width: `${t.rect!.width * 100}%`,
                  height: `${t.rect!.height * 100}%`,
                }}
              />
            ))}
        </div>
      </div>
      <h2>{p.title || p.filename}</h2>
      {p.caption && <p className="photo-caption">{p.caption}</p>}
      {p.description && <p className="muted">{p.description}</p>}
      <dl className="viewer-meta">
        {Object.entries({
          "Date taken": p.taken,
          "Date scanned": p.scanned,
          Place: p.place,
          Photographer: p.photographer,
          Credit: p.credit,
          Usage: p.rights,
          Added: new Date(p.createdAt).toLocaleDateString(),
        })
          .filter(([, value]) => value)
          .map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
      </dl>
      {p.tags.length > 0 && (
        <ul className="viewer-subjects">
          {p.tags.map((t) => (
            <li key={t.id}>
              {t.pid ? (
                <Link className="text-link" to={personUrl(t.pid)}>
                  {t.name}
                </Link>
              ) : (
                t.name
              )}{" "}
              · {t.status}
            </li>
          ))}
        </ul>
      )}
      <footer>
        <a className="btn btn-sm" href={api.fileUrl(p.id)}>
          <Download size={14} aria-hidden="true" />
          Download original
        </a>
        {photos.length > 1 && (
          <div>
            <button className="btn btn-sm" aria-label="Previous photo" onClick={() => move(-1)}>
              <ArrowLeft size={16} />
            </button>
            <button className="btn btn-sm" aria-label="Next photo" onClick={() => move(1)}>
              <ArrowRight size={16} />
            </button>
          </div>
        )}
      </footer>
    </dialog>
  );
}

export function usePhotoPortrait(pid: string) {
  return useQuery({ queryKey: ["portrait", pid], queryFn: () => photoApi.portrait(pid) });
}
