import { useDeferredValue, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { SlidersHorizontal, Search, ArrowDown, ArrowUp, X } from "lucide-react";
import { QueryError } from "../components/QueryState.tsx";
import { Modal } from "../components/Modal.tsx";
import { api } from "../lib/api.ts";
import { PersonContextMenu } from "../components/PersonContextMenu.tsx";
import { personUrl } from "../lib/links.ts";
import { baseColumns, directoryFields, directoryRows } from "../lib/directory.ts";
import { PageHeading } from "../components/icons.tsx";

const DEFAULT_COLUMNS = "dob,place,whoseSide,alive";
const PAGE_SIZE = 50;
export function DataGridPage() {
  const [params, setParams] = useSearchParams();
  const [config, setConfig] = useState(false);
  const patch = (changes: Record<string, string>, resetPage = true) =>
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        if (resetPage) next.delete("page");
        for (const [k, v] of Object.entries(changes)) {
          if (v || k === "columns") next.set(k, v);
          else next.delete(k);
        }
        return next;
      },
      { replace: true },
    );
  const search = params.get("q") ?? "";
  const q = useDeferredValue(search.trim());
  const people = useQuery({ queryKey: ["persons-all"], queryFn: () => api.persons() });
  const matching = useQuery({
    queryKey: ["directory-search", q],
    queryFn: () => api.persons({ q, limit: 50000 }),
    enabled: !!q,
  });
  const defs = useQuery({ queryKey: ["field-catalog"], queryFn: api.fieldCatalog });
  const columns = useMemo(
    () => [
      ...baseColumns,
      ...(defs.data ?? []).map((d) => ({ id: "custom." + d.id, name: d.name })),
    ],
    [defs.data],
  );
  const visible = (params.get("columns") ?? DEFAULT_COLUMNS)
    .split(",")
    .filter((c) => columns.some((d) => d.id === c));
  const customNeeded = [...visible, params.get("field") ?? "", params.get("sort") ?? ""].some((c) =>
    c.startsWith("custom."),
  );
  const values = useQuery({
    queryKey: ["directory-values"],
    queryFn: api.fieldValues,
    enabled: customNeeded,
  });
  const cell = useMemo(
    () => directoryFields(defs.data ?? [], values.data ?? []),
    [defs.data, values.data],
  );
  const rows = useMemo(
    () =>
      directoryRows(
        people.data ?? [],
        cell,
        {
          search: q,
          status: params.get("status") ?? "",
          sort: params.get("sort") || "name",
          descending: params.get("dir") === "desc",
          field: params.get("field") ?? "",
          match: params.get("match") ?? "",
          missing: params.get("missing") === "1",
        },
        new Set(matching.data?.map((p) => p.pid)),
      ),
    [people.data, cell, q, params, matching.data],
  );
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const page = Math.max(1, Math.min(pages, Number.parseInt(params.get("page") ?? "1", 10) || 1));
  const field = params.get("field") ?? "";
  const sort = params.get("sort") || "name";
  const desc = params.get("dir") === "desc";
  const sortButton = (id: string, label: string) => (
    <th
      scope="col"
      key={id}
      aria-sort={sort === id ? (desc ? "descending" : "ascending") : undefined}
    >
      <button onClick={() => patch({ sort: id, dir: sort === id && !desc ? "desc" : "" })}>
        {label}
        {sort === id && (desc ? <ArrowDown size={13} /> : <ArrowUp size={13} />)}
      </button>
    </th>
  );
  const failed = [people, defs, values, matching].find(
    (r) => r.isError && (r !== values || customNeeded) && (r !== matching || q),
  );
  return (
    <div className="directory-page">
      <div className="directory-heading">
        <PageHeading name="people">People</PageHeading>
        {people.data && <span className="chip">{people.data.length.toLocaleString()} records</span>}
      </div>
      <div className="directory-controls">
        <label className="directory-search">
          <Search size={17} aria-hidden="true" />
          <input
            aria-label="Search directory"
            placeholder="Name, ID, place or branch"
            value={search}
            onChange={(e) => patch({ q: e.target.value })}
          />
        </label>
        <select
          className="input"
          aria-label="Living status filter"
          value={params.get("status") ?? ""}
          onChange={(e) => patch({ status: e.target.value })}
        >
          <option value="">All statuses</option>
          <option value="living">Living</option>
          <option value="deceased">Deceased</option>
          <option value="unknown">Unknown</option>
        </select>
        <button className="btn" onClick={() => setConfig(true)}>
          <SlidersHorizontal size={16} /> Columns & filters
        </button>
      </div>
      {failed && <QueryError error={failed.error} retry={() => failed.refetch()} />}
      {people.isPending && <p role="status">Loading people…</p>}
      {field && (
        <div className="directory-controls">
          <span>
            Filtering {columns.find((c) => c.id === field)?.name ?? "field"} ·{" "}
            {params.get("missing") === "1" ? "Unrecorded" : params.get("match") || "Recorded"}
          </span>
          <button
            className="btn btn-sm"
            onClick={() => patch({ field: "", match: "", missing: "" })}
          >
            Clear field filter
          </button>
        </div>
      )}
      <div
        className="directory-frame"
        tabIndex={0}
        aria-label="Scrollable people table"
        role="region"
      >
        <table className="directory-table">
          <thead>
            <tr>
              {sortButton("name", "Person")}
              {visible.map((id) => sortButton(id, columns.find((c) => c.id === id)!.name))}
              <th scope="col">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((p) => (
              <tr key={p.pid}>
                <th scope="row">
                  <Link to={personUrl(p.pid)}>
                    <strong>{p.name}</strong>
                    <small>{p.pid}</small>
                  </Link>
                </th>
                {visible.map((id) => (
                  <td key={id}>
                    {id === "alive" && p.alive !== null ? (
                      <span className="directory-status" data-living={p.alive}>
                        {cell(p, id)}
                      </span>
                    ) : (
                      (cell(p, id) ?? (
                        <span aria-label="Unrecorded" className="muted">
                          —
                        </span>
                      ))
                    )}
                  </td>
                ))}
                <td>
                  <PersonContextMenu pid={p.pid} name={p.name} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!people.isPending && !failed && !rows.length && (
          <p className="directory-empty">
            {people.data?.length
              ? "No people match these filters."
              : "Add a person or import a family to start the directory."}
          </p>
        )}
      </div>
      <div className="directory-footer">
        <span role="status">
          {rows.length
            ? (page - 1) * PAGE_SIZE +
              1 +
              "–" +
              Math.min(page * PAGE_SIZE, rows.length) +
              " of " +
              rows.length.toLocaleString()
            : "0 results"}
        </span>
        <button
          className="btn btn-sm"
          disabled={page <= 1}
          onClick={() => patch({ page: String(page - 1) }, false)}
        >
          Previous
        </button>
        <button
          className="btn btn-sm"
          disabled={page >= pages}
          onClick={() => patch({ page: String(page + 1) }, false)}
        >
          Next
        </button>
      </div>
      {config && (
        <Modal titleId="directory-config" onClose={() => setConfig(false)}>
          <div className="dialog-heading">
            <h2 id="directory-config">Columns & filters</h2>
            <button className="icon-btn" aria-label="Close" onClick={() => setConfig(false)}>
              <X size={16} />
            </button>
          </div>
          <fieldset className="directory-fields">
            <legend>Show columns</legend>
            {columns.map((c) => (
              <label key={c.id}>
                <input
                  type="checkbox"
                  checked={visible.includes(c.id)}
                  onChange={(e) =>
                    patch({
                      columns: (e.target.checked
                        ? [...visible, c.id]
                        : visible.filter((id) => id !== c.id)
                      ).join(","),
                    })
                  }
                />
                {c.name}
              </label>
            ))}
          </fieldset>
          <label className="field">
            <span>Filter by field</span>
            <select
              className="input"
              value={field}
              onChange={(e) => patch({ field: e.target.value, match: "", missing: "" })}
            >
              <option value="">Any field</option>
              {columns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          {field && (
            <div className="directory-field-match">
              <label>
                <input
                  type="checkbox"
                  checked={params.get("missing") === "1"}
                  onChange={(e) => patch({ missing: e.target.checked ? "1" : "", match: "" })}
                />{" "}
                Unrecorded only
              </label>
              {params.get("missing") !== "1" && (
                <input
                  className="input"
                  aria-label="Field value"
                  value={params.get("match") ?? ""}
                  placeholder="Any recorded value"
                  onChange={(e) => patch({ match: e.target.value })}
                />
              )}
            </div>
          )}
          <button className="btn btn-primary" onClick={() => setConfig(false)}>
            Show {rows.length} people
          </button>
        </Modal>
      )}
    </div>
  );
}
