import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  EventKind,
  FamilyLink,
  GenealogySource,
  LifeEvent,
  NameKind,
  PersonName,
  ResearchNote,
  SourceReference,
} from "@ft/shared";
import { api } from "../lib/api.ts";
import { PersonPicker } from "./PersonPicker.tsx";
import { MutationError, QueryError } from "./QueryState.tsx";
import "./RecordPanels.css";

function Line({
  label,
  value,
  change,
  long = false,
  required = false,
  placeholder,
}: {
  label: string;
  value: string;
  change: (v: string) => void;
  long?: boolean;
  required?: boolean;
  placeholder?: string;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      {long ? (
        <textarea
          rows={3}
          className="input"
          required={required}
          value={value}
          placeholder={placeholder}
          onChange={(e) => change(e.target.value)}
        />
      ) : (
        <input
          className="input"
          required={required}
          value={value}
          placeholder={placeholder}
          onChange={(e) => change(e.target.value)}
        />
      )}
    </label>
  );
}
function Choice<T extends string>({
  label,
  value,
  choices,
  change,
}: {
  label: string;
  value: T;
  choices: readonly T[];
  change: (v: T) => void;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <select className="input" value={value} onChange={(e) => change(e.target.value as T)}>
        {choices.map((option) => (
          <option key={option}>{option}</option>
        ))}
      </select>
    </label>
  );
}
function EvidenceEditor({
  sources,
  value,
  change,
}: {
  sources: GenealogySource[];
  value: SourceReference[];
  change: (refs: SourceReference[]) => void;
}) {
  return (
    <fieldset className="section-stack">
      <legend>Sources and locators</legend>
      {value.map((ref, i) => (
        <div className="form-row" key={i}>
          <label className="field grow">
            <span>Evidence source</span>
            <select
              className="input"
              required
              value={ref.sourceId}
              onChange={(e) =>
                change(value.map((x, n) => (n === i ? { ...x, sourceId: e.target.value } : x)))
              }
            >
              <option value="">Select a source</option>
              {sources.map((s) => (
                <option value={s.id} key={s.id}>
                  {s.title}
                </option>
              ))}
            </select>
          </label>
          <Line
            label="Page or locator"
            value={ref.locator}
            change={(locator) => change(value.map((x, n) => (n === i ? { ...x, locator } : x)))}
          />
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => change(value.filter((_, n) => n !== i))}
          >
            Unlink source
          </button>
        </div>
      ))}
      {sources.length ? (
        <button
          type="button"
          className="btn btn-sm record-action"
          onClick={() => change([...value, { sourceId: "", locator: "" }])}
        >
          Cite source
        </button>
      ) : (
        <p className="muted">Create a source in Sources &amp; citations to cite it here.</p>
      )}
    </fieldset>
  );
}
function Evidence({ refs, sources }: { refs: SourceReference[]; sources: GenealogySource[] }) {
  return refs.length ? (
    <ul>
      {refs.map((r) => (
        <li key={JSON.stringify(r)}>
          {sources.find((s) => s.id === r.sourceId)?.title ?? r.sourceId}
          {r.locator && ` · ${r.locator}`}
        </li>
      ))}
    </ul>
  ) : null;
}
function useSources() {
  return useQuery({ queryKey: ["sources"], queryFn: api.sources }).data ?? [];
}
function RecordForm({
  save,
  done,
  children,
}: {
  save: () => Promise<unknown>;
  done: () => void;
  children: ReactNode;
}) {
  const qc = useQueryClient();
  const action = useMutation({
    mutationFn: save,
    onSuccess: async () => {
      await qc.invalidateQueries();
      done();
    },
  });
  return (
    <form
      className="record-editor no-print"
      onSubmit={(e) => {
        e.preventDefault();
        action.mutate();
      }}
    >
      {children}
      <div className="form-row">
        <button className="btn btn-sm btn-primary" disabled={action.isPending}>
          Save record
        </button>
        <button type="button" className="btn btn-sm" disabled={action.isPending} onClick={done}>
          Cancel
        </button>
      </div>
      <MutationError error={action.error} />
    </form>
  );
}
type CollectionProps<T extends { id: string }> = {
  title: string;
  add: string;
  pid: string;
  list: (pid: string) => Promise<T[]>;
  remove: (pid: string, id: string) => Promise<unknown>;
  render: (item: T) => ReactNode;
  editor: (item: T | undefined, done: () => void) => ReactNode;
  allowEdit?: (item: T) => boolean;
};
function Collection<T extends { id: string }>({
  title,
  add,
  pid,
  list,
  remove,
  render,
  editor,
  allowEdit,
}: CollectionProps<T>) {
  const qc = useQueryClient(),
    query = useQuery({ queryKey: ["records", title, pid], queryFn: () => list(pid) });
  const [editing, setEditing] = useState<T | "new" | null>(null);
  const del = useMutation({
    mutationFn: (id: string) => remove(pid, id),
    onSuccess: () => qc.invalidateQueries(),
  });
  return (
    <section className="card section-stack">
      <div className="section-heading">
        <h2>{title}</h2>
        {editing === null && (
          <button className="btn btn-sm no-print" onClick={() => setEditing("new")}>
            {add}
          </button>
        )}
      </div>
      {query.isPending && <p role="status">Loading records…</p>}
      {query.isError && <QueryError error={query.error} retry={() => query.refetch()} />}
      {editing !== null && (
        <div key={editing === "new" ? "new" : editing.id}>
          {editor(editing === "new" ? undefined : editing, () => setEditing(null))}
        </div>
      )}
      {query.data?.length === 0 && editing === null && <p className="muted">No records yet.</p>}
      {query.data?.map((item) => (
        <article className="record-row" key={item.id}>
          {render(item)}
          {(!allowEdit || allowEdit(item)) && (
            <div className="form-row no-print">
              <button className="btn btn-sm" onClick={() => setEditing(item)}>
                Edit record
              </button>
              <button
                className="btn btn-sm btn-danger"
                disabled={del.isPending}
                onClick={() => {
                  if (window.confirm("Remove this record? The prior state is kept in History.")) {
                    setEditing(null);
                    del.mutate(item.id);
                  }
                }}
              >
                Remove record
              </button>
            </div>
          )}
        </article>
      ))}
      <MutationError error={del.error} />
    </section>
  );
}
const nameKinds: NameKind[] = [
  "birth",
  "married",
  "adopted",
  "nickname",
  "alternate script",
  "transliteration",
  "other",
];
function NameEditor({ pid, item, done }: { pid: string; item?: PersonName; done: () => void }) {
  const [n, set] = useState<Omit<PersonName, "id" | "pid">>(() =>
    item
      ? {
          name: item.name,
          kind: item.kind,
          language: item.language,
          script: item.script,
          usedFrom: item.usedFrom,
          usedUntil: item.usedUntil,
        }
      : { name: "", kind: "birth", language: "", script: "", usedFrom: "", usedUntil: "" },
  );
  return (
    <RecordForm save={() => api.names.save(pid, n, item?.id)} done={done}>
      <Line
        label="Name as recorded"
        required
        value={n.name}
        change={(name) => set({ ...n, name })}
      />
      <Choice
        label="Name type"
        choices={nameKinds}
        value={n.kind}
        change={(kind) => set({ ...n, kind })}
      />
      <div className="responsive-two">
        <Line label="Language" value={n.language} change={(language) => set({ ...n, language })} />
        <Line label="Writing system" value={n.script} change={(script) => set({ ...n, script })} />
        <Line label="Used from" value={n.usedFrom} change={(usedFrom) => set({ ...n, usedFrom })} />
        <Line
          label="Used until"
          value={n.usedUntil}
          change={(usedUntil) => set({ ...n, usedUntil })}
        />
      </div>
    </RecordForm>
  );
}
const eventKinds: EventKind[] = [
  "birth",
  "naming",
  "adoption",
  "residence",
  "migration",
  "household",
  "education",
  "occupation",
  "marriage",
  "death",
  "funeral",
  "burial",
  "cremation",
  "other",
];
function EventEditor({
  pid,
  item,
  done,
  sources,
}: {
  pid: string;
  item?: LifeEvent;
  done: () => void;
  sources: GenealogySource[];
}) {
  const empty = {
    kind: "residence" as EventKind,
    title: "",
    date: "",
    endDate: "",
    place: "",
    description: "",
    preferred: false,
    preferenceReason: "",
    evidence: [] as SourceReference[],
    participants: [] as LifeEvent["participants"],
  };
  const [e, set] = useState<Omit<LifeEvent, "id" | "pid">>(
    () =>
      Object.fromEntries(
        Object.entries(empty).map(([k, v]) => [k, item?.[k as keyof typeof empty] ?? v]),
      ) as typeof empty,
  );
  return (
    <RecordForm save={() => api.events.save(pid, e, item?.id)} done={done}>
      <Choice
        label="Event type"
        choices={eventKinds}
        value={e.kind}
        change={(kind) => set({ ...e, kind })}
      />
      <Line label="Event title" value={e.title} change={(title) => set({ ...e, title })} required />
      <div className="responsive-two">
        <Line
          label="Date as recorded"
          value={e.date}
          placeholder="e.g. before 1941"
          change={(date) => set({ ...e, date })}
        />
        <Line label="End date" value={e.endDate} change={(endDate) => set({ ...e, endDate })} />
      </div>
      <Line label="Place as recorded" value={e.place} change={(place) => set({ ...e, place })} />
      <Line
        label="Description"
        long
        value={e.description}
        change={(description) => set({ ...e, description })}
      />
      <fieldset className="section-stack">
        <legend>Other participants</legend>
        {e.participants.map((p, i) => (
          <div key={i} className="form-row">
            <PersonPicker
              excludePid={pid}
              value={p.pid || null}
              onChange={(v) =>
                set({
                  ...e,
                  participants: e.participants.map((x, j) =>
                    j === i ? { ...x, pid: v ?? "" } : x,
                  ),
                })
              }
            />
            <Line
              required
              label="Role"
              value={p.role}
              change={(role) =>
                set({
                  ...e,
                  participants: e.participants.map((x, j) => (j === i ? { ...x, role } : x)),
                })
              }
            />
            <button
              className="btn btn-sm"
              type="button"
              onClick={() => set({ ...e, participants: e.participants.filter((_, j) => j !== i) })}
            >
              Remove participant
            </button>
          </div>
        ))}
        <button
          type="button"
          className="btn btn-sm record-action"
          onClick={() =>
            set({ ...e, participants: [...e.participants, { pid: "", role: "participant" }] })
          }
        >
          Add participant
        </button>
      </fieldset>
      <EvidenceEditor
        sources={sources}
        value={e.evidence}
        change={(evidence) => set({ ...e, evidence })}
      />
      <label>
        <input
          type="checkbox"
          checked={e.preferred}
          onChange={(v) => set({ ...e, preferred: v.target.checked })}
        />{" "}
        Preferred account for this event type
      </label>
      <Line
        label="Reason for preference"
        value={e.preferenceReason}
        change={(preferenceReason) => set({ ...e, preferenceReason })}
      />
    </RecordForm>
  );
}
export function LifeRecordsPanel({ pid }: { pid: string }) {
  const sources = useSources();
  return (
    <>
      <Collection
        pid={pid}
        title="Names"
        add="Add name"
        {...api.names}
        render={(n) => (
          <>
            <h3>{n.name}</h3>
            <p className="muted">
              {[
                n.kind,
                n.language,
                n.script,
                n.usedFrom && "From " + n.usedFrom,
                n.usedUntil && "Until " + n.usedUntil,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </>
        )}
        editor={(item, done) => <NameEditor pid={pid} item={item} done={done} />}
      />
      <Collection
        pid={pid}
        title="Life events"
        add="Add event"
        {...api.events}
        allowEdit={(e) => e.pid === pid}
        render={(e) => (
          <>
            <h3>{e.title}</h3>
            <p className="muted">
              {[
                e.kind,
                e.date || "Undated",
                e.endDate && "to " + e.endDate,
                e.place,
                e.preferred && "Preferred account",
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            {e.description && <p className="record-text">{e.description}</p>}
            {e.preferenceReason && <p>Reason for preference · {e.preferenceReason}</p>}
            {e.pid !== pid && (
              <Link className="text-link" to={`/person/${encodeURIComponent(e.pid)}?section=life`}>
                Open lead participant {e.pid}
              </Link>
            )}
            {!!e.participants.length && (
              <p>
                Participants ·{" "}
                {e.participants.map((p) => (
                  <span key={p.pid}>
                    <Link className="text-link" to={`/person/${encodeURIComponent(p.pid)}`}>
                      {p.pid}
                    </Link>{" "}
                    ({p.role}){" "}
                  </span>
                ))}
              </p>
            )}
            <Evidence refs={e.evidence} sources={sources} />
          </>
        )}
        editor={(item, done) => <EventEditor pid={pid} item={item} done={done} sources={sources} />}
      />
    </>
  );
}
function LinkEditor({
  pid,
  item,
  done,
  sources,
}: {
  pid: string;
  item?: FamilyLink;
  done: () => void;
  sources: GenealogySource[];
}) {
  const [direction, setDirection] = useState<"parent or guardian" | "child">(
    item?.parentPid === pid ? "child" : "parent or guardian",
  );
  const [other, setOther] = useState(direction === "child" ? item?.childPid : item?.parentPid);
  const [name, setName] = useState<string | null>(
    direction === "child" ? (item?.childName ?? null) : (item?.parentName ?? null),
  );
  const [kind, setKind] = useState<FamilyLink["kind"]>(item?.kind ?? "adoptive"),
    [startDate, setStart] = useState(item?.startDate ?? ""),
    [endDate, setEnd] = useState(item?.endDate ?? ""),
    [note, setNote] = useState(item?.note ?? ""),
    [sourceId, setSource] = useState(item?.sourceId ?? "");
  return (
    <RecordForm
      save={() => {
        if (!other) throw new Error("Choose a related person");
        return api.familyLinks.save(
          pid,
          {
            parentPid: direction === "child" ? pid : other,
            childPid: direction === "child" ? other : pid,
            kind,
            startDate,
            endDate,
            note,
            sourceId: sourceId || null,
          },
          item?.id,
        );
      }}
      done={done}
    >
      <Choice
        label="Related person is this person's"
        choices={["parent or guardian", "child"] as const}
        value={direction}
        change={setDirection}
      />
      <PersonPicker
        value={other ?? null}
        valueName={name}
        excludePid={pid}
        placeholder="Find related person…"
        onChange={(v, n) => {
          setOther(v ?? undefined);
          setName(n);
        }}
      />
      <Choice
        label="Relationship kind"
        choices={["adoptive", "step", "foster", "guardian"] as const}
        value={kind}
        change={setKind}
      />
      <div className="responsive-two">
        <Line label="Start date" value={startDate} change={setStart} />
        <Line label="End date" value={endDate} change={setEnd} />
      </div>
      <Line label="Relationship note" value={note} change={setNote} long />
      <label className="field">
        <span>Supporting source</span>
        <select className="input" value={sourceId} onChange={(e) => setSource(e.target.value)}>
          <option value="">Unrecorded</option>
          {sources.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title}
            </option>
          ))}
        </select>
      </label>
    </RecordForm>
  );
}
export function SocialLinksPanel({ pid }: { pid: string }) {
  const sources = useSources();
  return (
    <Collection
      pid={pid}
      title="Care and family relationships"
      add="Add relationship"
      {...api.familyLinks}
      render={(r) => {
        const parent = r.childPid === pid,
          other = parent ? r.parentPid : r.childPid;
        return (
          <>
            <h3>
              <Link className="text-link" to={`/person/${encodeURIComponent(other)}`}>
                {parent ? r.parentName : r.childName}
              </Link>
            </h3>
            <p>
              {r.kind}{" "}
              {r.kind === "guardian"
                ? parent
                  ? "of this person"
                  : "relationship · child"
                : parent
                  ? "parent"
                  : "child"}
            </p>
            <p className="muted">{[r.startDate, r.endDate].filter(Boolean).join(" – ")}</p>
            {r.note && <p>{r.note}</p>}
            {r.sourceId && <p>Source · {sources.find((s) => s.id === r.sourceId)?.title}</p>}
          </>
        );
      }}
      editor={(item, done) => <LinkEditor pid={pid} item={item} done={done} sources={sources} />}
    />
  );
}
function ResearchEditor({
  pid,
  item,
  done,
  sources,
}: {
  pid: string;
  item?: ResearchNote;
  done: () => void;
  sources: GenealogySource[];
}) {
  const empty = {
    kind: "question" as ResearchNote["kind"],
    status: "open" as ResearchNote["status"],
    title: "",
    body: "",
    conclusion: "",
    language: "",
    narrator: "",
    recorder: "",
    recordedOn: "",
    evidence: [] as SourceReference[],
  };
  const [n, set] = useState<Omit<ResearchNote, "id" | "pid">>(
    () =>
      Object.fromEntries(
        Object.entries(empty).map(([k, v]) => [k, item?.[k as keyof typeof empty] ?? v]),
      ) as typeof empty,
  );
  return (
    <RecordForm save={() => api.research.save(pid, n, item?.id)} done={done}>
      <Choice
        label="Record type"
        choices={["question", "story"] as const}
        value={n.kind}
        change={(kind) => set({ ...n, kind })}
      />
      <Line label="Title" required value={n.title} change={(title) => set({ ...n, title })} />
      <Line
        label={n.kind === "question" ? "Findings" : "Story text"}
        long
        value={n.body}
        change={(body) => set({ ...n, body })}
      />
      {n.kind === "question" ? (
        <>
          <Line
            label="Conclusion or candidate answer"
            value={n.conclusion}
            change={(conclusion) => set({ ...n, conclusion })}
          />
          <Choice
            label="Question status"
            choices={["open", "resolved"] as const}
            value={n.status}
            change={(status) => set({ ...n, status })}
          />
        </>
      ) : (
        <div className="responsive-two">
          <Line
            label="Language"
            value={n.language}
            change={(language) => set({ ...n, language })}
          />
          <Line
            label="Narrator"
            value={n.narrator}
            change={(narrator) => set({ ...n, narrator })}
          />
          <Line
            label="Recorder"
            value={n.recorder}
            change={(recorder) => set({ ...n, recorder })}
          />
          <Line
            label="Interview date"
            value={n.recordedOn}
            change={(recordedOn) => set({ ...n, recordedOn })}
          />
        </div>
      )}
      <EvidenceEditor
        sources={sources}
        value={n.evidence}
        change={(evidence) => set({ ...n, evidence })}
      />
    </RecordForm>
  );
}
export function ResearchPanel({ pid }: { pid: string }) {
  const sources = useSources();
  return (
    <Collection
      pid={pid}
      title="Stories and research"
      add="Add research record"
      {...api.research}
      render={(n) => (
        <>
          <h3>{n.title}</h3>
          <p className="muted">
            {(n.kind === "story"
              ? [
                  "Story",
                  n.language,
                  n.narrator && "Narrated by " + n.narrator,
                  n.recorder && "Recorded by " + n.recorder,
                  n.recordedOn,
                ]
              : ["Research question", n.status]
            )
              .filter(Boolean)
              .join(" · ")}
          </p>
          <p className="record-text">{n.body}</p>
          {n.conclusion && <p>{n.conclusion}</p>}
          <Evidence refs={n.evidence} sources={sources} />
        </>
      )}
      editor={(item, done) => (
        <ResearchEditor pid={pid} item={item} done={done} sources={sources} />
      )}
    />
  );
}
