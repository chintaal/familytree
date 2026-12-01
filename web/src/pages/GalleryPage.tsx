import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Search, SlidersHorizontal } from "lucide-react";
import { api, photoApi } from "../lib/api.ts";
import { PhotoCollection } from "../components/PhotoCollection.tsx";
import { QueryError, MutationError } from "../components/QueryState.tsx";
import { PageHeading } from "../components/icons.tsx";

function decade(taken: string) {
  const year = taken.match(/(?:^|\D)(\d{4})(?:\D|$)/)?.[1];
  return year ? `${Math.floor(Number(year) / 10) * 10}s` : taken ? "Other dates" : "Undated";
}
export function GalleryPage() {
  const [params, setParams] = useSearchParams();
  const photos = useQuery({ queryKey: ["photos"], queryFn: () => photoApi.photos() });
  const albums = useQuery({ queryKey: ["albums"], queryFn: photoApi.albums });
  const people = useQuery({ queryKey: ["persons-all"], queryFn: () => api.persons() });
  const events = useQuery({ queryKey: ["life-events"], queryFn: () => api.lifeEvents() });
  const qc = useQueryClient();
  const person = params.get("person") ?? "",
    album = params.get("album") ?? "",
    event = params.get("event") ?? "",
    place = params.get("place") ?? "",
    era = params.get("decade") ?? "",
    query = params.get("q") ?? "",
    missing = params.get("missing") === "1";
  const [newTitle, setNewTitle] = useState("");
  const activeFilters = [person, album, event, place, era, missing].filter(Boolean).length;
  const [filtersOpen, setFiltersOpen] = useState(activeFilters > 0);
  const update = (key: string, value: string) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set(key, value);
        else next.delete(key);
        next.delete("limit");
        return next;
      },
      { replace: true },
    );
  const create = useMutation({
    mutationFn: () => photoApi.createAlbum(newTitle),
    onSuccess: (a) => {
      setNewTitle("");
      update("album", a.id);
      qc.invalidateQueries({ queryKey: ["albums"] });
    },
  });
  const remove = useMutation({
    mutationFn: () => photoApi.deleteAlbum(album),
    onSuccess: () => {
      update("album", "");
      qc.invalidateQueries();
    },
  });
  const filtered = useMemo(
    () =>
      (photos.data ?? []).filter(
        (p) =>
          (!person || p.pid === person || p.tags.some((t) => t.pid === person)) &&
          (!album || p.albums.some((a) => a.id === album)) &&
          (!event || p.events.some((e) => e.id === event)) &&
          (!place || p.place === place) &&
          (!era || decade(p.taken) === era) &&
          (!missing || !p.description) &&
          (!query ||
            [
              p.filename,
              p.title,
              p.caption,
              p.place,
              p.description,
              p.taken,
              p.ownerName,
              ...p.tags.map((t) => t.name),
            ]
              .join(" ")
              .toLocaleLowerCase()
              .includes(query.trim().toLocaleLowerCase())),
      ),
    [photos.data, person, album, event, place, era, query, missing],
  );
  const limit = Math.max(24, Number(params.get("limit")) || 24);
  const places = [...new Set(photos.data?.map((p) => p.place).filter(Boolean))].sort();
  const decades = [...new Set(photos.data?.map((p) => decade(p.taken)))].sort();
  const selectedAlbum = albums.data?.find((a) => a.id === album);
  return (
    <div className="page-stack gallery-page">
      <PageHeading name="gallery">Family gallery</PageHeading>
      <section className="card section-stack" aria-label="Gallery filters">
        <div className="gallery-toolbar">
          <label className="directory-search">
            <Search size={17} aria-hidden="true" />
            <input
              type="search"
              aria-label="Search photos"
              placeholder="Search photos"
              value={query}
              onChange={(e) => update("q", e.target.value)}
            />
          </label>
          <button
            className="btn"
            aria-expanded={filtersOpen}
            aria-controls="gallery-filters"
            onClick={() => setFiltersOpen(!filtersOpen)}
          >
            <SlidersHorizontal size={16} aria-hidden="true" />
            Filters{activeFilters > 0 && <span className="chip">{activeFilters}</span>}
          </button>
          {(activeFilters > 0 || query) && (
            <button className="btn btn-sm" onClick={() => setParams({})}>
              Clear filters
            </button>
          )}
        </div>
        <div id="gallery-filters" className="gallery-filter-panel" hidden={!filtersOpen}>
          <div className="gallery-filters">
            <label className="field">
              <span>Person</span>
              <select
                className="input"
                value={person}
                onChange={(e) => update("person", e.target.value)}
              >
                <option value="">All people</option>
                {people.data?.map((p) => (
                  <option key={p.pid} value={p.pid}>
                    {p.name} · {p.pid}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Album</span>
              <select
                className="input"
                value={album}
                onChange={(e) => update("album", e.target.value)}
              >
                <option value="">All albums</option>
                {albums.data?.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Event</span>
              <select
                className="input"
                value={event}
                onChange={(e) => update("event", e.target.value)}
              >
                <option value="">All events</option>
                {events.data?.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.title || e.kind} · {e.pid}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Place</span>
              <select
                className="input"
                value={place}
                onChange={(e) => update("place", e.target.value)}
              >
                <option value="">All places</option>
                {places.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Decade taken</span>
              <select
                className="input"
                value={era}
                onChange={(e) => update("decade", e.target.value)}
              >
                <option value="">All dates</option>
                {decades.map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
            </label>
          </div>
          <label className="gallery-description-filter">
            <input
              type="checkbox"
              checked={missing}
              onChange={(e) => update("missing", e.target.checked ? "1" : "")}
            />{" "}
            Missing accessible description
          </label>
        </div>
        <details>
          <summary>Manage albums</summary>
          <form
            className="form-row"
            onSubmit={(e) => {
              e.preventDefault();
              create.mutate();
            }}
          >
            <label className="field">
              <span>Album title</span>
              <input
                className="input"
                value={newTitle}
                maxLength={200}
                onChange={(e) => setNewTitle(e.target.value)}
              />
            </label>
            <button className="btn btn-sm" disabled={!newTitle.trim() || create.isPending}>
              Create album
            </button>
            {selectedAlbum && (
              <button
                className="btn btn-danger btn-sm"
                type="button"
                disabled={remove.isPending}
                onClick={() => {
                  if (
                    confirm(
                      `Delete album “${selectedAlbum.title}”? Its photos will remain in the archive.`,
                    )
                  )
                    remove.mutate();
                }}
              >
                Delete selected album
              </button>
            )}
          </form>
          <MutationError error={create.error || remove.error} />
        </details>
      </section>
      {[photos, albums, events, people].map((q, i) =>
        q.isError ? <QueryError key={i} error={q.error} retry={() => q.refetch()} /> : null,
      )}
      {photos.isPending ? (
        <p role="status">Loading photographs…</p>
      ) : (
        photos.data && (
          <>
            <h2>
              {selectedAlbum?.title ?? "Photographs"} <small>{filtered.length}</small>
            </h2>
            {filtered.length ? (
              <PhotoCollection photos={filtered} limit={limit} />
            ) : (
              <p className="muted">
                {photos.data.length
                  ? "No photographs match these filters."
                  : "Attach a photograph on a person’s profile to start the gallery."}
              </p>
            )}
            {filtered.length > limit && (
              <button
                className="btn"
                onClick={() =>
                  setParams(
                    (prev) => {
                      const next = new URLSearchParams(prev);
                      next.set("limit", String(limit + 24));
                      return next;
                    },
                    { replace: true },
                  )
                }
              >
                Show more photographs
              </button>
            )}
          </>
        )
      )}
    </div>
  );
}
