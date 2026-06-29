import { useState } from "react";
import { useMutation, useQueryClient, useQuery } from "@tanstack/react-query";
import type { ImportReport } from "@ft/shared";
import { api } from "../lib/api.ts";
import { PageHeading } from "../components/icons.tsx";

export function ImportExportPage() {
  const qc = useQueryClient();
  const [report, setReport] = useState<ImportReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { data: meta } = useQuery({ queryKey: ["meta"], queryFn: api.meta });

  const upload = useMutation({
    mutationFn: (file: File) => api.importFile(file),
    onSuccess: (r) => { setReport(r); setError(null); qc.invalidateQueries(); },
    onError: (e) => setError(e instanceof Error ? e.message : String(e)),
  });

  const exports = [
    { fmt: "xlsm", label: "Excel (.xlsm)", desc: "Faithful twin — macros, all sheets & formulas preserved. Re-importable." },
    { fmt: "xlsx", label: "Excel (.xlsx)", desc: "Flat values-only table, no macros." },
    { fmt: "csv", label: "CSV", desc: "Plain comma-separated people table." },
    { fmt: "gedcom", label: "GEDCOM (.ged)", desc: "Standard genealogy format (Ancestry, MyHeritage…)." },
  ];

  return (
    <div style={{ maxWidth: 820, display: "flex", flexDirection: "column", gap: 18 }}>
      <PageHeading name="importExport">Import / Export</PageHeading>

      <div className="card" style={{ padding: 22 }}>
        <h3 style={{ marginTop: 0 }}>Import workbook</h3>
        <p style={{ color: "var(--color-muted)", fontSize: 14 }}>
          Upload your <code>.xlsm</code>/<code>.xlsx</code>. The <strong>Data</strong> sheet is read by column header,
          gender is normalized, <code>DNA</code> parents become roots, and the original file is stored so exports stay faithful.
        </p>
        <label className="btn btn-primary" style={{ cursor: "pointer" }}>
          {upload.isPending ? "Importing…" : "Choose file…"}
          <input type="file" accept=".xlsm,.xlsx" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) upload.mutate(f); }} />
        </label>
        {meta?.sourceFilename && <span style={{ marginLeft: 12, color: "var(--color-muted)", fontSize: 13 }}>Current: {meta.sourceFilename} ({meta.persons} people)</span>}

        {error && <div style={{ marginTop: 14, color: "var(--color-bad)" }}>✗ {error}</div>}
        {report && (
          <div style={{ marginTop: 16, display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 10 }}>
            <Metric label="People" value={report.persons} />
            <Metric label="Marriages" value={report.marriages} />
            <Metric label="Gender fixed" value={report.genderNormalized} />
            <Metric label="Warnings" value={report.warnings.length} />
            {report.warnings.length > 0 && (
              <div style={{ gridColumn: "1 / -1", maxHeight: 180, overflow: "auto", fontSize: 12, color: "var(--color-muted)" }}>
                {report.warnings.slice(0, 50).map((w, i) => <div key={i}>• {w}</div>)}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="card" style={{ padding: 22 }}>
        <h3 style={{ marginTop: 0 }}>Export</h3>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          {exports.map((x) => (
            <a key={x.fmt} href={api.exportUrl(x.fmt)} className="card" style={{ padding: 14, display: "block" }}>
              <div style={{ fontWeight: 700 }}>{x.label}</div>
              <div style={{ fontSize: 12, color: "var(--color-muted)", marginTop: 4 }}>{x.desc}</div>
            </a>
          ))}
        </div>
      </div>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <div className="card" style={{ padding: 12, textAlign: "center" }}>
      <div style={{ fontSize: 22, fontWeight: 800 }}>{value}</div>
      <div style={{ fontSize: 11, color: "var(--color-muted)" }}>{label}</div>
    </div>
  );
}
