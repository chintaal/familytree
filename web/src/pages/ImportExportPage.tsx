import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQueryClient, useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileUp,
  Loader2,
  Undo2,
  X,
} from "lucide-react";
import { PrivateCopyPanel } from "../components/PrivateCopyPanel.tsx";
import type {
  ImportTarget,
  ImportMode,
  ImportPreview,
  ImportReport,
  Person,
  TransferFormat,
} from "@ft/shared";
import { api } from "../lib/api.ts";
import { PageHeading } from "../components/icons.tsx";
import "./ImportExportPage.css";

const peopleLabel = (count: number) => (count === 1 ? "person" : "people");

const FORMATS: {
  format: TransferFormat;
  title: string;
  extension: string;
  description: string;
  badge: string;
}[] = [
  {
    format: "xlsm",
    title: "Original workbook",
    extension: ".xlsm",
    badge: "Keep the workbook",
    description:
      "Updates the imported workbook while retaining its other sheets, macros and existing formulas. Creates a clean workbook when no original is stored.",
  },
  {
    format: "xlsx",
    title: "Excel table",
    extension: ".xlsx",
    badge: "Easy to edit",
    description:
      "A clean Data sheet with all people, parent links and partner records. Opens in Excel, Numbers and Google Sheets.",
  },
  {
    format: "csv",
    title: "CSV table",
    extension: ".csv",
    badge: "Open format",
    description:
      "A UTF-8 table for spreadsheets and other tools. Includes every person field and partner record, ready to re-import.",
  },
  {
    format: "gedcom",
    title: "GEDCOM",
    extension: ".ged",
    badge: "Genealogy apps",
    description:
      "People, families, dates, places and notes in GEDCOM 5.5.1. Extra Family Tree fields are retained for re-import.",
  },
];
const LIMIT = 25 * 1024 * 1024;
function sizeLabel(bytes: number) {
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
function downloadReport(filename: string, report: ImportReport) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify({ filename, ...report }, null, 2)], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "family-tree-import-report.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ImportExportPage() {
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [manualMap, setManualMap] = useState(false);
  const [mapping, setMapping] = useState<(ImportTarget | null)[] | undefined>();
  const [file, setFile] = useState<File | null>(null);
  const [mode, setMode] = useState<ImportMode>("replace");
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [success, setSuccess] = useState<{ filename: string; report: ImportReport } | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exported, setExported] = useState<string | null>(null);
  const [undone, setUndone] = useState(false);
  const meta = useQuery({ queryKey: ["meta"], queryFn: api.meta });
  const refresh = async () => {
    await qc.cancelQueries();
    await qc.invalidateQueries();
  };
  const columns = useMutation({
    mutationFn: api.importColumns,
    onSuccess: (data) => setMapping(data.columns.map((col) => col.suggested)),
    onError: (e) => setError(e.message),
  });
  const inspect = useMutation({
    mutationFn: ({ selected, mode }: { selected: File; mode: ImportMode }) =>
      api.previewImport(selected, mode, manualMap && mode === "update" ? mapping : undefined),
    onSuccess: (data) => setPreview(data),
    onError: (e) => setError(e.message),
  });
  const upload = useMutation({
    mutationFn: ({ selected, token, mode }: { selected: File; token: string; mode: ImportMode }) =>
      api.importFile(selected, token, mode, manualMap && mode === "update" ? mapping : undefined),
    onSuccess: async (report, vars) => {
      setSuccess({ filename: vars.selected.name, report });
      setPreview(null);
      setFile(null);
      setConfirmed(false);
      setUndone(false);
      await refresh();
    },
    onError: (e) => {
      setError(e.message);
      setConfirmed(false);
      setPreview(null);
    },
  });
  const undo = useMutation({
    mutationFn: () => api.undoImport(success!.report.historyId!, success!.report.undoToken!),
    onSuccess: async () => {
      setUndone(true);
      await refresh();
    },
  });
  const download = useMutation({
    mutationFn: api.downloadExport,
    onSuccess: (filename) => setExported(filename),
  });
  const busy = columns.isPending || inspect.isPending || upload.isPending || undo.isPending;
  const updates = preview?.report.updates;
  const blocked =
    !!updates &&
    (updates.conflicts.length > 0 || !(updates.added.length || updates.changed.length));
  const choose = (selected: File) => {
    if (busy) return;
    setError(null);
    setFile(selected);
    columns.reset();
    setMapping(undefined);
    setPreview(null);
    setSuccess(null);
    setConfirmed(false);
    setUndone(false);
    undo.reset();
    if (!/\.(xlsm|xlsx|csv|ged|gedcom)$/i.test(selected.name)) {
      setError("Choose an .xlsm, .xlsx, .csv or .ged file.");
      return;
    }
    if (mode === "update" && !/\.(csv|xlsx)$/i.test(selected.name)) {
      setError("Add/update supports CSV and XLSX files only.");
      return;
    }
    if (!selected.size) {
      setError("This file is empty. Choose a file that contains people.");
      return;
    }
    if (selected.size > LIMIT) {
      setError("This file is too large. The maximum size is 25 MB.");
      return;
    }
    if (manualMap && mode === "update") columns.mutate(selected);
    else inspect.mutate({ selected, mode });
  };
  const clear = () => {
    setFile(null);
    setPreview(null);
    setError(null);
    setConfirmed(false);
    columns.reset();
    setMapping(undefined);
    inspect.reset();
  };

  return (
    <div className="transfer-page">
      <div>
        <PageHeading name="importExport">Import / Export</PageHeading>
        <p className="transfer-intro">
          Bring your family into the workspace, or take a copy with you.
        </p>
      </div>
      <div className="transfer-current card" aria-live="polite">
        <div className="transfer-current-icon">
          <FileSpreadsheet size={22} aria-hidden="true" />
        </div>
        <div className="transfer-grow">
          <strong>Your family</strong>
          {meta.isPending ? (
            <p>Loading current family…</p>
          ) : meta.isError ? (
            <p role="alert">
              Could not load family details.{" "}
              <button className="transfer-text-button" onClick={() => meta.refetch()}>
                Try again
              </button>
            </p>
          ) : (
            <p>
              {meta.data.persons.toLocaleString()} people
              {meta.data.sourceFilename
                ? ` · ${meta.data.sourceFilename}`
                : " · No file imported yet"}
            </p>
          )}
        </div>
        <Link className="btn btn-sm" to="/history">
          History & backups
        </Link>
      </div>

      <section className="card transfer-section" aria-labelledby="import-title" aria-busy={busy}>
        <div className="transfer-section-head">
          <span className="transfer-section-icon">
            <FileUp size={17} aria-hidden="true" />
          </span>
          <div>
            <h2 id="import-title">Import family data</h2>
            <p>Choose a file, review the preview, then import.</p>
          </div>
        </div>
        {!preview && !success && (
          <fieldset className="transfer-mode" disabled={busy}>
            <legend>Import mode</legend>
            <label>
              <input
                type="radio"
                name="import-mode"
                checked={mode === "replace"}
                onChange={() => {
                  clear();
                  setMode("replace");
                }}
              />
              Replace family (all supported formats)
            </label>
            <label>
              <input
                type="radio"
                name="import-mode"
                checked={mode === "update"}
                onChange={() => {
                  clear();
                  setMode("update");
                }}
              />
              Add/update records (CSV or XLSX)
            </label>
            {mode === "update" && (
              <label>
                <input
                  type="checkbox"
                  checked={manualMap}
                  onChange={(e) => {
                    clear();
                    setManualMap(e.target.checked);
                  }}
                />
                Choose source columns manually
              </label>
            )}
            <small>
              {mode === "update"
                ? "Add people or edit records with IDs from this family. Blank cells and unlisted people are kept."
                : "Replace all current family records with the contents of one file."}
            </small>
          </fieldset>
        )}
        <input
          ref={input}
          type="file"
          hidden
          aria-label="Choose family data file"
          accept={mode === "update" ? ".xlsx,.csv" : ".xlsm,.xlsx,.csv,.ged,.gedcom"}
          disabled={busy}
          onChange={(e) => {
            const selected = e.target.files?.[0];
            e.target.value = "";
            if (selected) choose(selected);
          }}
        />
        {!preview && !success && (
          <div
            className={`transfer-drop${dragging ? " is-dragging" : ""}`}
            onDragOver={(e) => {
              e.preventDefault();
              if (!busy) setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              if (busy) return;
              if (e.dataTransfer.files.length !== 1) {
                setError("Drop one file at a time.");
                return;
              }
              choose(e.dataTransfer.files[0]);
            }}
          >
            {inspect.isPending ? (
              <Loader2 className="transfer-spinner" size={28} aria-hidden="true" />
            ) : (
              <FileUp size={28} aria-hidden="true" />
            )}
            <strong>
              {inspect.isPending ? "Reading and checking your file…" : "Drop your family file here"}
            </strong>
            <span>
              {file
                ? `${file.name} · ${sizeLabel(file.size)}`
                : mode === "update"
                  ? "Excel (.xlsx) or CSV · Up to 25 MB"
                  : "Excel (.xlsm, .xlsx), CSV or GEDCOM (.ged) · Up to 25 MB"}
            </span>
            <button
              className="btn btn-primary"
              disabled={busy}
              onClick={() => input.current?.click()}
            >
              Choose file
            </button>
            <small>
              Choosing a file only previews it. Your family stays as it is until you import.
            </small>
          </div>
        )}
        {!preview && !success && columns.data && mapping && file && (
          <fieldset disabled={busy} className="section-stack">
            <legend>Map columns from {file.name}</legend>
            <p>
              Assign one column to Person ID and one to Name. Skip columns you want to leave out.
              Partner records and custom fields require separate editing.
            </p>
            {columns.data.columns.map((col, i) => (
              <label className="field" key={i}>
                <span id={`import-column-${i}`}>
                  {col.label} (column {i + 1})
                </span>
                <select
                  aria-labelledby={`import-column-${i}`}
                  value={mapping[i] ?? ""}
                  onChange={(e) =>
                    setMapping(
                      mapping.map((value, j) =>
                        j === i ? (e.target.value as ImportTarget) || null : value,
                      ),
                    )
                  }
                >
                  <option value="">Skip column</option>
                  {columns.data!.targets.map((target) => (
                    <option value={target.key} key={target.key}>
                      {target.label}
                    </option>
                  ))}
                </select>
              </label>
            ))}
            <button
              className="btn btn-primary"
              onClick={() => {
                setError(null);
                inspect.mutate({ selected: file, mode });
              }}
            >
              Preview mapped updates
            </button>
          </fieldset>
        )}
        {error && (
          <div className="notice notice-error" role="alert">
            {error}
            {file && !preview && !columns.data && !inspect.isPending && (
              <button className="btn btn-sm" onClick={() => choose(file)}>
                Preview again
              </button>
            )}
          </div>
        )}
        {preview && file && (
          <div className="transfer-review">
            <div className="transfer-file">
              <FileSpreadsheet size={24} aria-hidden="true" />
              <div className="transfer-grow">
                <strong>{preview.filename}</strong>
                <span>{sizeLabel(file.size)} · Ready to review</span>
              </div>
              <button
                className="icon-btn"
                aria-label="Remove selected file"
                disabled={busy}
                onClick={clear}
              >
                <X size={18} />
              </button>
            </div>
            {updates ? (
              <UpdateReview preview={preview} />
            ) : (
              <>
                <div className="transfer-metrics">
                  <Metric label="People" value={preview.report.persons} />
                  <Metric label="Partner records" value={preview.report.marriages} />
                  <Metric label="Values normalized" value={preview.report.genderNormalized} />
                  <Metric label="Rows skipped" value={preview.report.skippedRows ?? 0} />
                </div>
                <details className="transfer-details">
                  <summary>
                    {preview.sample.length === 1
                      ? "Preview the person"
                      : `Preview the first ${preview.sample.length} people`}
                  </summary>
                  <div className="transfer-table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Person ID</th>
                          <th>Name</th>
                          <th>Father</th>
                          <th>Mother</th>
                          <th>Primary partner</th>
                        </tr>
                      </thead>
                      <tbody>
                        {preview.sample.map((p) => (
                          <tr key={p.pid}>
                            <td>{p.pid}</td>
                            <td>{p.name}</td>
                            <td>{p.fatherPid ?? "—"}</td>
                            <td>{p.motherPid ?? "—"}</td>
                            <td>{p.spousePid ?? "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              </>
            )}
            {mode === "update" && manualMap && columns.data && mapping && (
              <details>
                <summary>Reviewed column mapping</summary>
                <ul>
                  {columns.data.columns.map((column, i) => (
                    <li key={i}>
                      {column.label} →{" "}
                      {columns.data!.targets.find((target) => target.key === mapping[i])?.label ??
                        "Skipped"}
                    </li>
                  ))}
                </ul>
                <button
                  className="btn"
                  disabled={busy}
                  onClick={() => {
                    setConfirmed(false);
                    setPreview(null);
                  }}
                >
                  Edit column mapping
                </button>
              </details>
            )}
            <Warnings report={preview.report} filename={preview.filename} />
            <div className="transfer-replace">
              <strong>
                {updates
                  ? "Apply changes by exact Person ID"
                  : preview.currentPersons
                    ? `Replace ${preview.currentPersons.toLocaleString()} current ${peopleLabel(preview.currentPersons)} with ${preview.report.persons.toLocaleString()} ${peopleLabel(preview.report.persons)}`
                    : `Import ${preview.report.persons.toLocaleString()} ${peopleLabel(preview.report.persons)} into your family`}
              </strong>
              <p>
                {updates
                  ? "Blank cells won't erase existing values. Unlisted people, partners, attachments, custom fields, life records and the workbook template are kept. Changing a cited claim unlinks its citations."
                  : "This replaces the current people, partners, attachments, sources and citations. Custom fields, life records and albums are also cleared. History saves the previous family, its files and its original workbook."}
              </p>
              <label>
                <input
                  type="checkbox"
                  checked={confirmed}
                  disabled={busy || blocked}
                  onChange={(e) => setConfirmed(e.target.checked)}
                />
                {updates
                  ? "I have verified that matching IDs refer to the same people."
                  : preview.currentPersons
                    ? "I have reviewed this file and want to replace the current family."
                    : "I have reviewed this file and want to import these people."}
              </label>
            </div>
            <div className="transfer-actions">
              <button className="btn" disabled={busy} onClick={clear}>
                Cancel
              </button>
              <button
                className="btn btn-primary"
                disabled={!confirmed || busy || blocked}
                onClick={() => {
                  setError(null);
                  upload.mutate({ selected: file, token: preview.token, mode: preview.mode });
                }}
              >
                {updates
                  ? upload.isPending
                    ? "Applying updates…"
                    : "Apply updates"
                  : upload.isPending
                    ? "Importing family…"
                    : "Import family"}
              </button>
            </div>
          </div>
        )}
        {success && (
          <div className="transfer-success" role="status">
            <CheckCircle2 size={25} aria-hidden="true" />
            <div className="transfer-grow">
              <strong>
                {undone
                  ? "Previous family restored"
                  : success.report.updates
                    ? "Family updates applied"
                    : "Your family has been imported"}
              </strong>
              <p>
                {undone
                  ? "The import has been undone. Your earlier data is back in the workspace."
                  : success.report.updates
                    ? `${success.report.updates.added.length.toLocaleString()} added and ${success.report.updates.changed.length.toLocaleString()} updated from ${success.filename}.`
                    : `${success.report.persons.toLocaleString()} people and ${success.report.marriages.toLocaleString()} partner records imported from ${success.filename}.`}
              </p>
              {!undone && <Warnings report={success.report} filename={success.filename} />}
              <div className="transfer-actions">
                {!undone && success.report.historyId && success.report.undoToken && (
                  <button className="btn btn-sm" disabled={busy} onClick={() => undo.mutate()}>
                    <Undo2 size={14} />
                    {undo.isPending ? "Restoring…" : "Undo import"}
                  </button>
                )}
                <button
                  className="btn btn-sm"
                  disabled={busy}
                  onClick={() => {
                    setSuccess(null);
                    clear();
                    undo.reset();
                  }}
                >
                  Choose another file
                </button>
                {!undone && (
                  <Link className="btn btn-sm" to="/data">
                    View people
                  </Link>
                )}
              </div>
              {undo.isError && (
                <p className="transfer-error" role="alert">
                  {undo.error.message} <Link to="/history">Open History</Link>
                </p>
              )}
            </div>
          </div>
        )}
        <details className="transfer-details">
          <summary>File requirements</summary>
          <ul>
            <li>
              <strong>Excel:</strong> a single worksheet (such as Sheet1), or a sheet named Data in
              a workbook with multiple sheets. Person ID and Name columns are required.
            </li>
            <li>
              <strong>CSV:</strong> UTF-8 with a header row. Person ID (or PID) and Name are
              required. Comma, semicolon and tab separators are accepted.
            </li>
            <li>
              <strong>GEDCOM:</strong> UTF-8 GEDCOM 5.5.1 or 7 with individual and family records.
              Unsupported events, sources and media are listed as warnings.
            </li>
            <li>
              Person IDs stay the same. Missing references and duplicate rows are listed in the
              preview for review.
            </li>
          </ul>
        </details>
      </section>

      <section className="card transfer-section" aria-labelledby="export-title">
        <div className="transfer-section-head">
          <span className="transfer-section-icon">
            <Download size={17} aria-hidden="true" />
          </span>
          <div>
            <h2 id="export-title">Export your family</h2>
            <p>Download all people and relationships in the format you need.</p>
          </div>
        </div>
        {!meta.isPending && !meta.isError && !meta.data.persons && (
          <p className="notice">Add or import people to enable family exports.</p>
        )}
        <div className="transfer-formats">
          {FORMATS.map((format) => (
            <div className="transfer-format" key={format.format}>
              <div className="transfer-format-top">
                <span className="transfer-extension">{format.extension}</span>
                <small>{format.badge}</small>
              </div>
              <h3>{format.title}</h3>
              <p>{format.description}</p>
              <button
                className="btn"
                disabled={busy || download.isPending || !meta.data?.persons}
                onClick={() => {
                  setExported(null);
                  download.mutate(format.format);
                }}
              >
                {download.isPending && download.variables === format.format ? (
                  <Loader2 size={16} className="transfer-spinner" />
                ) : (
                  <Download size={16} aria-hidden="true" />
                )}
                {download.isPending && download.variables === format.format
                  ? "Preparing…"
                  : `Download ${format.extension}`}
              </button>
            </div>
          ))}
        </div>
        {download.isError && (
          <p className="notice notice-error" role="alert">
            {download.error.message}
          </p>
        )}
        {exported && (
          <p className="transfer-download-success" role="status">
            <CheckCircle2 size={16} aria-hidden="true" />
            Download prepared: {exported}
          </p>
        )}
        <p className="transfer-note">
          These formats carry people and relationships. For a complete copy with photos, documents,
          map coordinates, custom fields, life records, photo albums, citations and history, create
          a backup in <Link to="/history">History & backups</Link>. Excel recalculates workbook
          formulas when you open the file.
        </p>
      </section>
      <PrivateCopyPanel />
    </div>
  );
}

const FIELD_LABELS: Partial<Record<keyof Person, string>> = {
  dob: "Birth date",
  fatherPid: "Father",
  motherPid: "Mother",
  sortOrder: "Sort order",
  siblingNumber: "Sibling number",
  whoseSide: "Branch",
};

function UpdateReview({ preview }: { preview: ImportPreview }) {
  const updates = preview.report.updates!;
  return (
    <>
      <div className="transfer-metrics">
        <Metric label="New people" value={updates.added.length} />
        <Metric label="People to update" value={updates.changed.length} />
        <Metric label="Unchanged" value={updates.unchanged} />
        <Metric label="Blocking conflicts" value={updates.conflicts.length} />
      </div>
      {updates.conflicts.length ? (
        <div className="notice notice-error" role="alert">
          <strong>
            No changes can be applied. Fix these conflicts in the file and preview again.
          </strong>
          <ul>
            {updates.conflicts.slice(0, 10).map((conflict, i) => (
              <li key={i}>{conflict}</li>
            ))}
          </ul>
          {updates.conflicts.length > 10 && <p>The download includes all conflicts.</p>}
        </div>
      ) : !updates.added.length && !updates.changed.length ? (
        <p className="notice">No people would change. Nothing will be imported.</p>
      ) : null}
      {(updates.added.length > 0 || updates.changed.length > 0) && (
        <details className="transfer-details">
          <summary>Review affected people</summary>
          <ul>
            {preview.updateAddedSample?.map(({ pid, name }) => (
              <li key={pid}>
                <strong>
                  {name} ({pid})
                </strong>{" "}
                — new person
              </li>
            ))}
            {preview.updateSample?.map(({ pid, name, changes }) => (
              <li key={pid}>
                <strong>
                  {name} ({pid})
                </strong>
                <ul>
                  {changes.map(({ field, before, after }) => (
                    <li key={field}>
                      {FIELD_LABELS[field] ?? field}: <del>{before}</del> → <ins>{after}</ins>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
          {(updates.added.length > (preview.updateAddedSample?.length ?? 0) ||
            updates.changed.length > (preview.updateSample?.length ?? 0)) && (
            <p>The download includes all affected IDs and field names.</p>
          )}
        </details>
      )}
      <div>
        <button
          className="btn btn-sm"
          onClick={() => downloadReport(preview.filename, preview.report)}
        >
          Download change report
        </button>
      </div>
    </>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <div className="transfer-metric">
      <strong>{value.toLocaleString()}</strong>
      <span>{label}</span>
    </div>
  );
}
function Warnings({ report, filename }: { report: ImportReport; filename: string }) {
  return report.warnings.length ? (
    <details className="transfer-warnings">
      <summary>
        <AlertTriangle size={16} aria-hidden="true" />
        {report.warnings.length.toLocaleString()}{" "}
        {report.warnings.length === 1 ? "warning" : "warnings"} to review
      </summary>
      <div className="transfer-warning-list">
        <ul>
          {report.warnings.slice(0, 200).map((warning, i) => (
            <li key={i}>{warning}</li>
          ))}
        </ul>
      </div>
      {report.warnings.length > 200 && <p>Showing the first 200 warnings.</p>}
      <button className="btn btn-sm" onClick={() => downloadReport(filename, report)}>
        Download full report
      </button>
    </details>
  ) : (
    <p className="transfer-clean">
      <CheckCircle2 size={15} aria-hidden="true" />
      No data warnings found.
    </p>
  );
}
