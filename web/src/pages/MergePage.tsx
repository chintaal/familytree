import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { PersonPicker } from "../components/PersonPicker.tsx";
import { api } from "../lib/api.ts";
import { MutationError } from "../components/QueryState.tsx";
import { PageHeading } from "../components/icons.tsx";
import type { MergePlan } from "@ft/shared";

export function MergePage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [target, setTarget] = useState<string | null>(params.get("target")),
    [source, setSource] = useState<string | null>(params.get("source"));
  const [targetName, setTargetName] = useState<string | null>(null),
    [sourceName, setSourceName] = useState<string | null>(null);
  const [plan, setPlan] = useState<MergePlan | null>(null),
    [choices, setChoices] = useState<Record<string, "target" | "source">>({});
  const [confirmed, setConfirmed] = useState(false);
  const preview = useMutation({
    mutationFn: () => api.mergePreview(target!, source!),
    onSuccess: (p) => {
      setPlan(p);
      setChoices({});
      setConfirmed(false);
    },
  });
  const merge = useMutation({
    mutationFn: () => api.merge(target!, source!, choices, plan!.token),
    onSuccess: () => {
      qc.invalidateQueries();
      navigate(`/person/${target}`);
    },
  });
  const reset = () => {
    setPlan(null);
    setConfirmed(false);
    preview.reset();
    merge.reset();
  };
  const display = (value: unknown) =>
    value === null
      ? "Unknown"
      : typeof value === "boolean"
        ? value
          ? "Yes"
          : "No"
        : String(value);
  return (
    <div className="page-stack" style={{ maxWidth: 960 }}>
      <PageHeading name="quality">Merge duplicate people</PageHeading>
      <p className="muted">
        Keep one person ID and move the other person’s family links, photos and documents into it.
        Review differences before merging. You can restore the previous family state from{" "}
        <Link className="text-link" to="/history">
          History
        </Link>
        .
      </p>
      <form
        className="card section-stack"
        onSubmit={(e) => {
          e.preventDefault();
          if (target && source && target !== source) preview.mutate();
        }}
      >
        <div className="responsive-two">
          <label className="field">
            <span>Keep this person & ID</span>
            <PersonPicker
              value={target}
              valueName={targetName}
              excludePid={source ?? undefined}
              onChange={(p, n) => {
                setTarget(p);
                setTargetName(n);
                reset();
              }}
            />
          </label>
          <label className="field">
            <span>Merge this person into it</span>
            <PersonPicker
              value={source}
              valueName={sourceName}
              excludePid={target ?? undefined}
              onChange={(p, n) => {
                setSource(p);
                setSourceName(n);
                reset();
              }}
            />
          </label>
        </div>
        <button
          className="btn btn-primary"
          style={{ alignSelf: "flex-start" }}
          disabled={!target || !source || target === source || preview.isPending}
        >
          {preview.isPending ? "Checking links…" : "Preview merge"}
        </button>
        <MutationError error={preview.error} />
      </form>
      {plan && (
        <section className="card section-stack">
          <h2>
            {plan.source.name} → {plan.target.name}
          </h2>
          <p>
            {plan.references} people have references to {plan.source.pid}. Empty fields are filled
            from the duplicate. For differing values, choose which to keep. Citations for discarded
            values are unlinked; their sources are kept.
          </p>
          <div className="table-scroll">
            <table className="feature-table">
              <thead>
                <tr>
                  <th>Field</th>
                  <th>Keep {plan.target.pid}</th>
                  <th>Use {plan.source.pid}</th>
                </tr>
              </thead>
              <tbody>
                {plan.conflicts.map((c) => (
                  <tr key={c.field}>
                    <th>{c.label ?? c.field.replace(/([A-Z])/g, " $1")}</th>
                    {(["target", "source"] as const).map((side) => (
                      <td key={side}>
                        <label>
                          <input
                            type="radio"
                            name={c.field}
                            checked={(choices[c.field] ?? "target") === side}
                            onChange={() => {
                              setChoices({ ...choices, [c.field]: side });
                              setConfirmed(false);
                            }}
                          />{" "}
                          {display(c[side])}
                        </label>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {plan.conflicts.length === 0 && <p>No conflicting values.</p>}
          <label>
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
            />{" "}
            I reviewed the people and want to merge {plan.source.pid} into {plan.target.pid}.
          </label>
          <button
            className="btn btn-primary"
            style={{ alignSelf: "flex-start" }}
            disabled={!confirmed || merge.isPending}
            onClick={() => merge.mutate()}
          >
            {merge.isPending ? "Merging…" : "Merge people"}
          </button>
          <MutationError error={merge.error} />
        </section>
      )}
    </div>
  );
}
