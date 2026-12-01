import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { geoEquirectangular, geoPath, type GeoPermissibleObjects } from "d3";
import { birthdayCalendar } from "../lib/birthdayCalendar.ts";
import type { Birthday, PlaceGroup } from "@ft/shared";
import land from "../assets/world-land.json";
import { api } from "../lib/api.ts";
import { MutationError, QueryError } from "../components/QueryState.tsx";
import { PageHeading } from "../components/icons.tsx";

const projection = geoEquirectangular()
  .scale(900 / (2 * Math.PI))
  .translate([450, 225]);
const landPath = geoPath(projection)(land as GeoPermissibleObjects) ?? "";
function localToday() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function HeritagePage() {
  const [params, setParams] = useSearchParams();
  const views = ["timeline", "places", "birthdays", "sources"] as const;
  const tab = views.find((view) => view === params.get("tab")) ?? "timeline";
  return (
    <div className="page-stack" style={{ maxWidth: 1200 }}>
      <PageHeading name="heritage">Family heritage</PageHeading>
      <div className="seg heritage-views no-print" role="group" aria-label="Heritage views">
        {views.map((id) => (
          <button
            key={id}
            className={`seg-item ${tab === id ? "active" : ""}`}
            aria-pressed={tab === id}
            onClick={() => setParams({ tab: id })}
          >
            {id[0].toUpperCase() + id.slice(1)}
          </button>
        ))}
      </div>
      {tab === "places" ? (
        <Places />
      ) : tab === "birthdays" ? (
        <Birthdays />
      ) : tab === "sources" ? (
        <SourceLibrary />
      ) : (
        <Timeline />
      )}
    </div>
  );
}
function Timeline() {
  const query = useQuery({ queryKey: ["chronology"], queryFn: api.chronology });
  const [search, setSearch] = useState("");
  const entries =
    query.data?.filter((p) =>
      [p.name, p.place, p.title, p.date, p.endDate]
        .join(" ")
        .toLowerCase()
        .includes(search.toLowerCase()),
    ) ?? [];
  const dated = entries.filter((e) => e.sortDate),
    undated = entries.filter((e) => !e.sortDate);
  return (
    <section className="card section-stack">
      <div className="section-heading">
        <h2>Family timeline</h2>
        <button className="btn btn-sm no-print" onClick={() => window.print()}>
          Print / PDF
        </button>
      </div>
      <input
        className="input no-print"
        aria-label="Search timeline"
        placeholder="Filter by person, event, place or date…"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {query.isError ? (
        <QueryError error={query.error} retry={() => query.refetch()} />
      ) : query.isPending ? (
        <p role="status">Loading timeline…</p>
      ) : !entries.length ? (
        <p className="muted">No matching life events or recorded birth and partnership dates.</p>
      ) : null}
      {[
        { heading: "Dated events", items: dated },
        { heading: "Undated or unplaced in time", items: undated },
      ].map(
        ({ heading, items }) =>
          items.length > 0 && (
            <div key={heading}>
              <h3>{heading}</h3>
              <ol className="timeline-list">
                {items.map((e) => (
                  <li key={e.id}>
                    <span>
                      {e.date || "Undated"}
                      {e.endDate && " – " + e.endDate}
                    </span>
                    <div>
                      <strong>{e.title}</strong> ·{" "}
                      <Link
                        className="text-link"
                        to={`/person/${encodeURIComponent(e.pid)}?section=life`}
                      >
                        {e.name}
                      </Link>
                      {e.preferred && " · Preferred account"}
                      {e.place && <div className="muted">{e.place}</div>}
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          ),
      )}
    </section>
  );
}
function SourceLibrary() {
  const sources = useQuery({ queryKey: ["sources"], queryFn: api.sources });
  const [search, setSearch] = useState(""),
    [selected, setSelected] = useState("");
  const uses = useQuery({
    queryKey: ["source-uses", selected],
    queryFn: () => api.sourceUses(selected),
    enabled: !!selected,
  });
  return (
    <section className="card section-stack">
      <h2>Source library</h2>
      <input
        className="input"
        aria-label="Filter sources"
        placeholder="Find a title or collection…"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {sources.isPending && <p role="status">Loading sources…</p>}
      {sources.isError && <QueryError error={sources.error} retry={() => sources.refetch()} />}
      {!sources.isPending && !sources.isError && !sources.data?.length && (
        <p className="muted">Add a source from a person’s Evidence section.</p>
      )}
      {sources.data
        ?.filter((s) => (s.title + " " + s.details).toLowerCase().includes(search.toLowerCase()))
        .map((s) => (
          <article className="record-row" key={s.id}>
            <div className="section-heading">
              <h3>{s.title}</h3>
              <button
                className="btn btn-sm"
                aria-expanded={s.id === selected}
                onClick={() => setSelected(s.id === selected ? "" : s.id)}
              >
                {s.id === selected ? "Hide references" : "View references"}
              </button>
            </div>
            {s.details && <p className="record-text">{s.details}</p>}
            {s.attachmentId && (
              <a className="text-link" href={api.fileUrl(s.attachmentId)}>
                Download source file
              </a>
            )}
            {s.id === selected &&
              (uses.isError ? (
                <QueryError error={uses.error} retry={() => uses.refetch()} />
              ) : uses.isPending ? (
                <p>Loading references…</p>
              ) : !uses.data.length ? (
                <p>No linked claims.</p>
              ) : (
                <ul>
                  {uses.data.map((r) => (
                    <li key={JSON.stringify(r)}>
                      <Link
                        className="text-link"
                        to={`/person/${encodeURIComponent(r.pid)}?section=${r.section}`}
                      >
                        {r.name}
                      </Link>{" "}
                      · {r.label}
                      {r.locator && " · " + r.locator}
                    </li>
                  ))}
                </ul>
              ))}
          </article>
        ))}
    </section>
  );
}
function Places() {
  const query = useQuery({ queryKey: ["places"], queryFn: api.places });
  const [selected, setSelected] = useState<string | null>(null),
    [search, setSearch] = useState("");
  const groups = query.data ?? [];
  const active = groups.find((p) => p.place === selected);
  const mapped = groups.filter((p) => p.latitude !== null && p.longitude !== null);
  return (
    <section className="card section-stack">
      <div className="section-heading">
        <h2>Family places</h2>
        <button className="btn btn-sm no-print" onClick={() => window.print()}>
          Print / PDF
        </button>
      </div>
      <p className="muted">
        {mapped.length} of {groups.length} recorded places are on the map. Select a place to enter
        coordinates. The map runs locally; place names are never sent to a lookup service.
      </p>
      {query.isError ? (
        <QueryError error={query.error} retry={() => query.refetch()} />
      ) : (
        <>
          <svg
            className="family-map"
            viewBox="0 0 900 450"
            role="img"
            aria-label="World map of recorded family places"
          >
            <rect width="900" height="450" fill="var(--color-bg-2)" />
            <path
              d={landPath}
              fill="var(--color-surface-2)"
              stroke="var(--color-border)"
              strokeWidth="0.6"
            />
            {[-60, -30, 0, 30, 60].map((lat) => (
              <line
                key={lat}
                x1={0}
                x2={900}
                y1={225 - lat * 2.5}
                y2={225 - lat * 2.5}
                stroke="var(--color-border)"
                strokeDasharray="3 5"
              />
            ))}
            {mapped.map((p) => {
              const [x, y] = projection([p.longitude!, p.latitude!])!;
              return (
                <g
                  key={p.place}
                  role="button"
                  tabIndex={0}
                  aria-label={`${p.place}: ${p.pids.length} people`}
                  onClick={() => setSelected(p.place)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelected(p.place);
                    }
                  }}
                  style={{ cursor: "pointer" }}
                >
                  <circle
                    cx={x}
                    cy={y}
                    r={Math.min(18, 5 + Math.sqrt(p.pids.length))}
                    fill={selected === p.place ? "var(--color-accent)" : "var(--color-primary)"}
                    stroke="var(--color-text)"
                    strokeWidth="1"
                    opacity="0.85"
                  />
                  <title>
                    {p.place} · {p.pids.length} people
                  </title>
                </g>
              );
            })}
          </svg>
          <small className="muted">Land outlines: Natural Earth, public domain.</small>
          <div className="responsive-two">
            <div className="section-stack">
              <input
                className="input"
                value={search}
                aria-label="Search places"
                placeholder="Find a place…"
                onChange={(e) => setSearch(e.target.value)}
              />
              <div className="place-list">
                {groups
                  .filter((p) => p.place.toLowerCase().includes(search.toLowerCase()))
                  .map((p) => (
                    <button
                      key={p.place}
                      className={`list-row place-button ${selected === p.place ? "selected" : ""}`}
                      onClick={() => setSelected(p.place)}
                    >
                      <span className="grow">{p.place}</span>
                      <small>
                        {p.pids.length} people · {p.latitude === null ? "Unmapped" : "Mapped"}
                      </small>
                    </button>
                  ))}
                {!groups.length && (
                  <p className="muted">Add a place to a person’s profile to start.</p>
                )}
              </div>
            </div>
            {active ? (
              <PlaceEditor key={active.place} place={active} />
            ) : (
              <p className="muted">Choose a place to locate it and see its people.</p>
            )}
          </div>
        </>
      )}
    </section>
  );
}
function PlaceEditor({ place }: { place: PlaceGroup }) {
  const qc = useQueryClient();
  const { data: people } = useQuery({ queryKey: ["persons-all"], queryFn: () => api.persons() });
  const [lat, setLat] = useState(place.latitude?.toString() ?? ""),
    [lon, setLon] = useState(place.longitude?.toString() ?? "");
  const save = useMutation({
    mutationFn: () => api.locate(place.place, Number(lat), Number(lon)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["places"] }),
  });
  const remove = useMutation({
    mutationFn: () => api.unlocate(place.place),
    onSuccess: () => {
      setLat("");
      setLon("");
      qc.invalidateQueries({ queryKey: ["places"] });
    },
  });
  return (
    <div className="section-stack">
      <h3>{place.place}</h3>
      <form
        className="section-stack no-print"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <div className="form-row">
          <label className="field grow">
            <span>Latitude (−90 to 90)</span>
            <input
              className="input"
              type="number"
              min={-90}
              max={90}
              step="any"
              required
              value={lat}
              onChange={(e) => setLat(e.target.value)}
            />
          </label>
          <label className="field grow">
            <span>Longitude (−180 to 180)</span>
            <input
              className="input"
              type="number"
              min={-180}
              max={180}
              step="any"
              required
              value={lon}
              onChange={(e) => setLon(e.target.value)}
            />
          </label>
        </div>
        <div className="form-row">
          <button className="btn btn-primary" disabled={save.isPending || !lat || !lon}>
            Save location
          </button>
          {place.latitude !== null && (
            <button
              type="button"
              className="btn"
              disabled={remove.isPending}
              onClick={() => remove.mutate()}
            >
              Remove pin
            </button>
          )}
        </div>
        <MutationError error={save.error || remove.error} />
        {save.isSuccess && <p role="status">Location saved.</p>}
      </form>
      <h3>People ({place.pids.length})</h3>
      <div className="place-list">
        {place.pids.map((pid) => (
          <Link key={pid} className="list-row text-link" to={`/person/${pid}`}>
            {people?.find((p) => p.pid === pid)?.name ?? pid}
          </Link>
        ))}
      </div>
    </div>
  );
}
function Birthdays() {
  const [days, setDays] = useState(90);
  const today = useMemo(localToday, []);
  const query = useQuery({
    queryKey: ["birthdays", today, days],
    queryFn: () => api.birthdays(today, days),
  });
  return (
    <section className="card section-stack">
      <div className="section-heading">
        <h2>Upcoming birthdays</h2>
        <div className="form-row no-print">
          <label>
            Next{" "}
            <select
              className="input"
              value={days}
              onChange={(e) => setDays(Number(e.target.value))}
            >
              {[30, 90, 180, 366].map((n) => (
                <option key={n} value={n}>
                  {n} days
                </option>
              ))}
            </select>
          </label>
          <button
            className="btn btn-sm"
            disabled={!query.data?.length}
            onClick={() => downloadBirthdays(query.data ?? [])}
          >
            Download calendar
          </button>
        </div>
      </div>
      <p className="muted">
        For people marked Living with a complete birth date. February 29 birthdays fall on February
        28 in non-leap years. Calendar reminders repeat yearly in your calendar app.
      </p>
      {query.isError ? (
        <QueryError error={query.error} retry={() => query.refetch()} />
      ) : query.isPending ? (
        <p>Loading birthdays…</p>
      ) : !query.data.length ? (
        <p className="muted">
          No birthdays in this window. Add full birth dates and living status to see upcoming
          birthdays.
        </p>
      ) : (
        query.data.map((b) => (
          <div key={b.pid} className="list-row">
            <time className="birthday-date">{b.date}</time>
            <div className="grow">
              <Link className="text-link" to={`/person/${b.pid}`}>
                {b.name}
              </Link>
              <div className="muted">
                Turns {b.age} · {b.daysAway === 0 ? "Today" : `In ${b.daysAway} days`}
              </div>
            </div>
          </div>
        ))
      )}
    </section>
  );
}
function downloadBirthdays(birthdays: Birthday[]) {
  const url = URL.createObjectURL(
    new Blob([birthdayCalendar(birthdays)], { type: "text/calendar;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "family-birthdays.ics";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
