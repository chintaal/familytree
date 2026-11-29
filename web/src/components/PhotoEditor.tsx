import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Photo, PhotoDetails, PhotoRect, PhotoTag, Portrait } from "@ft/shared";
import { api, photoApi } from "../lib/api.ts";
import { PersonPicker } from "./PersonPicker.tsx";
import { MutationError, QueryError } from "./QueryState.tsx";

const fields = [
  ["title", "Photo title", 300],
  ["description", "Accessible description", 4000],
  ["taken", "Date taken", 120],
  ["scanned", "Date scanned", 120],
  ["place", "Photo place", 500],
  ["photographer", "Photographer", 300],
  ["credit", "Source or credit", 1000],
  ["rights", "Usage note", 1000],
] as const;
const fullFrame = { x: 0, y: 0, width: 1, height: 1 };

function RectInputs({
  label,
  value,
  onChange,
}: {
  label: string;
  value: PhotoRect;
  onChange: (r: PhotoRect) => void;
}) {
  return (
    <fieldset className="rect-inputs">
      <legend>{label} (%)</legend>
      {(["x", "y", "width", "height"] as const).map((key) => (
        <label key={key} className="field">
          <span>{{ x: "Left", y: "Top", width: "Width", height: "Height" }[key]}</span>
          <input
            className="input"
            type="number"
            min={key === "width" || key === "height" ? 1 : 0}
            max={100}
            step={1}
            value={Math.round(value[key] * 100)}
            onChange={(e) => onChange({ ...value, [key]: Number(e.target.value) / 100 })}
          />
        </label>
      ))}
    </fieldset>
  );
}

function FramePreview({ photo, rect }: { photo: Photo; rect: PhotoRect }) {
  return (
    <div className="frame-preview">
      <div>
        <img src={photoApi.previewUrl(photo.id)} alt="Original framing" />
        <span
          className="subject-rect"
          style={{
            left: `${rect.x * 100}%`,
            top: `${rect.y * 100}%`,
            width: `${rect.width * 100}%`,
            height: `${rect.height * 100}%`,
          }}
        />
      </div>
    </div>
  );
}

export function PhotoEditor({
  photo,
  pid,
  portrait,
}: {
  photo: Photo;
  pid?: string;
  portrait?: Portrait | null;
}) {
  const qc = useQueryClient();
  const [draft, setDraft] = useState<PhotoDetails>(
    () => Object.fromEntries(fields.map(([key]) => [key, photo[key]])) as unknown as PhotoDetails,
  );
  const [album, setAlbum] = useState("");
  const [newAlbum, setNewAlbum] = useState("");
  const [event, setEvent] = useState("");
  const [subject, setSubject] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [status, setStatus] = useState<PhotoTag["status"]>("identified");
  const [box, setBox] = useState<PhotoRect | null>(null);
  const [crop, setCrop] = useState<PhotoRect>(portrait?.crop ?? fullFrame);
  const list = useQuery({ queryKey: ["albums"], queryFn: photoApi.albums });
  const events = useQuery({ queryKey: ["life-events"], queryFn: () => api.lifeEvents() });
  const write = useMutation({
    mutationFn: (fn: () => Promise<unknown>) => fn(),
    onSuccess: () => qc.invalidateQueries(),
  });
  const [message, setMessage] = useState("");
  function run(fn: () => Promise<unknown>, done: string) {
    setMessage("");
    write.mutate(fn, { onSuccess: () => setMessage(done) });
  }
  return (
    <fieldset className="photo-editor" disabled={write.isPending}>
      <form
        className="photo-edit-form"
        onSubmit={(e) => {
          e.preventDefault();
          run(() => photoApi.details(photo.id, draft), "Photo details saved.");
        }}
      >
        {fields.map(([key, label, max]) => (
          <label key={key} className="field">
            <span>{label}</span>
            {key === "description" ? (
              <textarea
                className="input"
                maxLength={max}
                value={draft[key]}
                onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
              />
            ) : (
              <input
                className="input"
                maxLength={max}
                value={draft[key]}
                onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
              />
            )}
          </label>
        ))}
        <button className="btn btn-sm">Save photo details</button>
      </form>
      <div className="photo-edit-form">
        <h4>Albums</h4>
        {list.isError && <QueryError error={list.error} retry={() => list.refetch()} />}
        {photo.albums.map((a) => (
          <div className="photo-link-row" key={a.id}>
            {a.title}
            <button
              className="text-link"
              aria-label={`Remove from ${a.title}`}
              onClick={() =>
                run(
                  () => photoApi.link(photo.id, "album", a.id, false),
                  "Album membership removed.",
                )
              }
            >
              Unlink
            </button>
          </div>
        ))}
        <label className="field">
          <span>Existing album</span>
          <select className="input" value={album} onChange={(e) => setAlbum(e.target.value)}>
            <option value="">Select album</option>
            {list.data
              ?.filter((a) => !photo.albums.some((p) => p.id === a.id))
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title}
                </option>
              ))}
          </select>
        </label>
        <button
          className="btn btn-sm"
          disabled={!album || photo.albums.some((a) => a.id === album)}
          onClick={() =>
            run(() => photoApi.link(photo.id, "album", album, true), "Photo linked to album.")
          }
        >
          Add to album
        </button>
        <label className="field">
          <span>New album title</span>
          <input
            className="input"
            value={newAlbum}
            maxLength={200}
            onChange={(e) => setNewAlbum(e.target.value)}
          />
        </label>
        <button
          className="btn btn-sm"
          disabled={!newAlbum.trim()}
          onClick={() =>
            run(async () => {
              const a = await photoApi.createAlbum(newAlbum);
              setNewAlbum("");
              setAlbum(a.id);
              await qc.invalidateQueries({ queryKey: ["albums"] });
            }, "Album created. Choose Add to album to include this photo.")
          }
        >
          Create album
        </button>
      </div>
      <div className="photo-edit-form">
        <h4>Events</h4>
        {events.isError && <QueryError error={events.error} retry={() => events.refetch()} />}
        {photo.events.map((e) => (
          <div className="photo-link-row" key={e.id}>
            {e.title}
            <button
              className="text-link"
              aria-label={`Unlink ${e.title}`}
              onClick={() =>
                run(() => photoApi.link(photo.id, "event", e.id, false), "Event link removed.")
              }
            >
              Unlink
            </button>
          </div>
        ))}
        <label className="field">
          <span>Life event</span>
          <select className="input" value={event} onChange={(e) => setEvent(e.target.value)}>
            <option value="">Select event</option>
            {events.data
              ?.filter((e) => !photo.events.some((p) => p.id === e.id))
              .map((e) => (
                <option key={e.id} value={e.id}>
                  {e.title || e.kind} · {e.pid}
                </option>
              ))}
          </select>
        </label>
        <button
          className="btn btn-sm"
          disabled={!event || photo.events.some((e) => e.id === event)}
          onClick={() => run(() => photoApi.link(photo.id, "event", event, true), "Event linked.")}
        >
          Link event
        </button>
      </div>
      <div className="photo-edit-form">
        <h4>People in this photo</h4>
        {photo.tags.map((t) => (
          <div className="photo-link-row" key={t.id}>
            {t.name} · {t.status}
            <button
              className="text-link"
              aria-label={`Remove tag for ${t.name}`}
              onClick={() => run(() => photoApi.removeTag(photo.id, t.id), "Tag removed.")}
            >
              Remove tag
            </button>
          </div>
        ))}
        <label className="field">
          <span>Identification</span>
          <select
            className="input"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as PhotoTag["status"]);
              setSubject(null);
              setName("");
            }}
          >
            <option value="identified">Identified</option>
            <option value="unidentified">Unidentified</option>
            <option value="disputed">Disputed</option>
          </select>
        </label>
        {status !== "unidentified" && (
          <label className="field">
            <span>Tagged person</span>
            <PersonPicker
              value={subject}
              valueName={name}
              onChange={(id, n) => {
                setSubject(id);
                setName(n ?? "");
              }}
            />
          </label>
        )}
        {status !== "identified" && !subject && (
          <label className="field">
            <span>Subject description</span>
            <input
              className="input"
              maxLength={300}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
        )}
        <label>
          <input
            type="checkbox"
            checked={!!box}
            onChange={(e) => setBox(e.target.checked ? fullFrame : null)}
          />{" "}
          Mark position on photo
        </label>
        {box && (
          <>
            <FramePreview photo={photo} rect={box} />
            <RectInputs label="Subject position" value={box} onChange={setBox} />
          </>
        )}
        <button
          className="btn btn-sm"
          disabled={!subject && (!name.trim() || status === "identified")}
          onClick={() =>
            run(async () => {
              await photoApi.addTag(photo.id, { pid: subject, name, status, rect: box });
              setName("");
              setSubject(null);
              setBox(null);
            }, "Subject tagged.")
          }
        >
          Save tag
        </button>
      </div>
      {pid && portrait?.attachmentId === photo.id && (
        <div className="photo-edit-form">
          <h4>Portrait framing</h4>
          <FramePreview photo={photo} rect={crop} />
          <RectInputs label="Portrait crop" value={crop} onChange={setCrop} />
          <div className="form-row">
            <button
              className="btn btn-sm"
              onClick={() =>
                run(() => photoApi.setPortrait(pid, photo.id, crop), "Portrait crop saved.")
              }
            >
              Save crop
            </button>
            <button
              className="btn btn-sm"
              onClick={() =>
                run(async () => {
                  await photoApi.setPortrait(pid, photo.id, null);
                  setCrop(fullFrame);
                }, "Full frame restored.")
              }
            >
              Reset crop
            </button>
          </div>
        </div>
      )}
      {message && (
        <p className="muted" role="status">
          {message}
        </p>
      )}
      <MutationError error={write.error} />
    </fieldset>
  );
}
