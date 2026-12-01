import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CustomFieldKind, CustomFieldValue, PersonCustomField } from "@ft/shared";
import { api } from "../lib/api.ts";
import { MutationError, QueryError } from "./QueryState.tsx";
import "./RecordPanels.css";

const types: Record<CustomFieldKind, string> = {
  text: "Short text",
  longText: "Long text",
  number: "Number",
  date: "Date",
  boolean: "Yes or no",
  choice: "Single choice",
};
export function CustomFieldsPanel({ pid }: { pid: string }) {
  const query = useQuery({
    queryKey: ["custom-fields", pid],
    queryFn: () => api.customFields(pid),
  });
  const [creating, setCreating] = useState(false),
    [showEmpty, setShowEmpty] = useState(false);
  const items = query.data ?? [],
    unused = items.filter((f) => f.value === null);
  return (
    <section className="card section-stack">
      <div className="section-heading">
        <h2>Custom fields</h2>
        <button className="btn btn-sm no-print" onClick={() => setCreating(!creating)}>
          {creating ? "Close definition form" : "Create field"}
        </button>
      </div>
      {creating && (
        <DefinitionForm
          done={() => {
            setCreating(false);
            setShowEmpty(true);
          }}
        />
      )}
      {query.isPending && <p role="status">Loading fields…</p>}
      {query.isError && <QueryError error={query.error} retry={() => query.refetch()} />}
      {query.data && !items.length && (
        <p className="muted">
          Create a field for details your family records, such as occupation or home language.
        </p>
      )}
      {items
        .filter((f) => f.value !== null || showEmpty)
        .map((field) => (
          <ValueRow key={field.id} field={field} pid={pid} />
        ))}
      {!!unused.length && (
        <button
          className="btn btn-sm no-print record-action"
          aria-expanded={showEmpty}
          onClick={() => setShowEmpty(!showEmpty)}
        >
          {showEmpty ? "Hide" : "Show"} unfilled fields ({unused.length})
        </button>
      )}
    </section>
  );
}
function DefinitionForm({ done }: { done: () => void }) {
  const qc = useQueryClient();
  const [name, setName] = useState(""),
    [kind, setKind] = useState<CustomFieldKind>("text"),
    [options, setOptions] = useState("");
  const save = useMutation({
    mutationFn: () =>
      api.createCustomField({
        name,
        kind,
        options:
          kind === "choice"
            ? options
                .split("\n")
                .map((x) => x.trim())
                .filter(Boolean)
            : [],
      }),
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
        save.mutate();
      }}
    >
      <p className="muted">This definition will be available on every profile.</p>
      <div className="responsive-two">
        <label className="field">
          <span>Field name</span>
          <input
            className="input"
            required
            maxLength={100}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label className="field">
          <span>Field type</span>
          <select
            className="input"
            value={kind}
            onChange={(e) => setKind(e.target.value as CustomFieldKind)}
          >
            {Object.entries(types).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
      </div>
      {kind === "choice" && (
        <label className="field">
          <span>Options (one per line)</span>
          <textarea
            className="input"
            required
            value={options}
            onChange={(e) => setOptions(e.target.value)}
          />
        </label>
      )}
      <button className="btn btn-primary record-action" disabled={save.isPending}>
        Create definition
      </button>
      <MutationError error={save.error} />
    </form>
  );
}
function display(field: PersonCustomField) {
  if (field.kind === "choice") return field.options.find((o) => o.id === field.value)?.label;
  if (typeof field.value === "boolean") return field.value ? "Yes" : "No";
  return field.value;
}
function ValueRow({ pid, field }: { pid: string; field: PersonCustomField }) {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false),
    [draft, setDraft] = useState(""),
    [previous, setPrevious] = useState<CustomFieldValue | null>(null);
  const save = useMutation({
    mutationFn: (value: CustomFieldValue | null) =>
      api.setCustomValue(pid, field.id, value, previous),
    onSuccess: async () => {
      await qc.invalidateQueries();
      setEditing(false);
    },
  });
  const inputProps = { className: "input", "aria-label": field.name, value: draft, required: true };
  return (
    <article className={`record-row ${field.value === null ? "no-print" : ""}`}>
      <div className="section-heading">
        <div>
          <h3>{field.name}</h3>
          <small className="muted no-print">{types[field.kind]}</small>
        </div>
        {!editing && (
          <button
            className="btn btn-sm no-print"
            onClick={() => {
              setDraft(String(field.value ?? ""));
              setPrevious(field.value);
              setEditing(true);
              save.reset();
            }}
          >
            {field.value === null ? "Set value" : "Edit value"}
          </button>
        )}
      </div>
      {!editing ? (
        field.value !== null && <p className="record-text">{display(field)}</p>
      ) : (
        <form
          className="record-editor no-print"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate(
              field.kind === "number"
                ? Number(draft)
                : field.kind === "boolean"
                  ? draft === "true"
                  : draft,
            );
          }}
        >
          {field.kind === "boolean" || field.kind === "choice" ? (
            <select {...inputProps} onChange={(e) => setDraft(e.target.value)}>
              <option value="">Choose a value</option>
              {(field.kind === "boolean"
                ? [
                    { id: "true", label: "Yes" },
                    { id: "false", label: "No" },
                  ]
                : field.options
              ).map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          ) : field.kind === "longText" ? (
            <textarea {...inputProps} maxLength={4000} onChange={(e) => setDraft(e.target.value)} />
          ) : (
            <input
              {...inputProps}
              type={field.kind === "number" ? "number" : "text"}
              step="any"
              maxLength={250}
              placeholder={field.kind === "date" ? "YYYY, YYYY-MM or YYYY-MM-DD" : undefined}
              onChange={(e) => setDraft(e.target.value)}
            />
          )}
          <div className="form-row">
            <button className="btn btn-primary btn-sm" disabled={save.isPending || !draft.trim()}>
              Save value
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setEditing(false);
                save.reset();
              }}
            >
              Cancel
            </button>
            {previous !== null && (
              <button
                type="button"
                className="btn btn-sm"
                disabled={save.isPending}
                onClick={() => save.mutate(null)}
              >
                Clear value
              </button>
            )}
          </div>
        </form>
      )}
      <MutationError error={save.error} />
    </article>
  );
}
