import { useId, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { Person, PersonView, Gender } from "@ft/shared";
import { MutationError } from "./QueryState.tsx";
import { api } from "../lib/api.ts";
import { PersonPicker } from "./PersonPicker.tsx";
import { IconLabel } from "./icons.tsx";

interface Props {
  mode: "create" | "edit";
  initial?: PersonView | null;
  onDone: (pid: string) => void;
  onCancel: () => void;
  onDeleted?: () => void;
}

function Seg<T extends string | number>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; color?: string }[];
}) {
  return (
    <div className="seg" role="group" aria-labelledby={label} style={{ width: "100%" }}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          aria-pressed={o.value === value}
          className={"seg-item" + (o.value === value ? " active" : "")}
          style={{
            flex: 1,
            justifyContent: "center",
            color: o.value === value && o.color ? o.color : undefined,
          }}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function PersonForm({ mode, initial, onDone, onCancel, onDeleted }: Props) {
  const qc = useQueryClient();
  const genderLabelId = useId();
  const statusLabelId = useId();
  const [original] = useState<Partial<Person>>(() => ({
    name: initial?.name ?? "",
    gender: initial?.gender ?? "U",
    dob: initial?.dob ?? null,
    place: initial?.place ?? null,
    whoseSide: initial?.whoseSide ?? null,
    alive: initial?.alive ?? null,
    fatherPid: initial?.fatherPid ?? null,
    motherPid: initial?.motherPid ?? null,
    spousePid: initial?.spousePid ?? null,
    siblingNumber: initial?.siblingNumber ?? null,
    identity: initial?.identity ?? null,
    comment: initial?.comment ?? null,
  }));
  const [draft, setDraft] = useState(original);
  const [names, setNames] = useState({
    father: initial?.fatherName ?? null,
    mother: initial?.motherName ?? null,
    spouse: initial?.spouseName ?? null,
  });

  const set = (patch: Partial<Person>) => setDraft((d) => ({ ...d, ...patch }));
  const refreshAll = () => qc.invalidateQueries();
  const changed = (Object.keys(draft) as (keyof Person)[]).filter(
    (key) => draft[key] !== original[key],
  );

  const save = useMutation({
    mutationFn: async () => {
      if (mode === "create") return api.createPerson(draft);
      const changes = Object.fromEntries(changed.map((key) => [key, draft[key]]));
      const previous = Object.fromEntries(changed.map((key) => [key, original[key]]));
      return api.patchPerson(initial!.pid, changes, previous);
    },
    onSuccess: (res) => {
      refreshAll();
      onDone(res.pid);
    },
  });

  const remove = useMutation({
    mutationFn: () => api.deletePerson(initial!.pid),
    onSuccess: () => {
      refreshAll();
      onDeleted?.();
    },
  });

  const aliveValue =
    draft.alive === null || draft.alive === undefined ? "U" : draft.alive ? "Y" : "N";

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (
          draft.name?.trim() &&
          !save.isPending &&
          !remove.isPending &&
          (mode === "create" || changed.length)
        )
          save.mutate();
      }}
      className="person-form"
    >
      <label className="field">
        <span>Full name</span>
        <input
          className="input"
          autoFocus
          required
          maxLength={300}
          value={draft.name ?? ""}
          placeholder="e.g. Anita Sharma"
          onChange={(e) => set({ name: e.target.value })}
        />
      </label>

      <div className="field">
        <span id={genderLabelId}>Gender</span>
        <Seg<Gender>
          label={genderLabelId}
          value={(draft.gender ?? "U") as Gender}
          onChange={(v) => set({ gender: v })}
          options={[
            { value: "M", label: "Male", color: "var(--color-male)" },
            { value: "F", label: "Female", color: "var(--color-female)" },
            { value: "U", label: "Unknown" },
          ]}
        />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <label className="field">
          <span>Date of birth</span>
          <input
            className="input"
            value={draft.dob ?? ""}
            placeholder="YYYY-MM-DD"
            onChange={(e) => set({ dob: e.target.value || null })}
          />
        </label>
        <label className="field">
          <span>Branch / side</span>
          <input
            className="input"
            value={draft.whoseSide ?? ""}
            placeholder="DP / BVA…"
            onChange={(e) => set({ whoseSide: e.target.value || null })}
          />
        </label>
      </div>

      <label className="field">
        <span>Place</span>
        <input
          className="input"
          value={draft.place ?? ""}
          placeholder="City, region"
          onChange={(e) => set({ place: e.target.value || null })}
        />
      </label>

      <div className="field">
        <span id={statusLabelId}>Living status</span>
        <Seg<string>
          label={statusLabelId}
          value={aliveValue}
          onChange={(v) => set({ alive: v === "U" ? null : v === "Y" })}
          options={[
            { value: "Y", label: "Living", color: "var(--color-good)" },
            { value: "N", label: "Deceased" },
            { value: "U", label: "Unknown" },
          ]}
        />
      </div>

      <details className="person-form-details" open={mode === "edit"}>
        <summary>Family links and additional details</summary>
        <div className="person-form-details-body">
          <label className="field">
            <span>Father</span>
            <PersonPicker
              value={draft.fatherPid ?? null}
              valueName={names.father}
              excludePid={initial?.pid}
              onChange={(pid, name) => {
                set({ fatherPid: pid });
                setNames((n) => ({ ...n, father: name }));
              }}
            />
          </label>
          <label className="field">
            <span>Mother</span>
            <PersonPicker
              value={draft.motherPid ?? null}
              valueName={names.mother}
              excludePid={initial?.pid}
              onChange={(pid, name) => {
                set({ motherPid: pid });
                setNames((n) => ({ ...n, mother: name }));
              }}
            />
          </label>
          <label className="field">
            <span>Primary spouse</span>
            <PersonPicker
              value={draft.spousePid ?? null}
              valueName={names.spouse}
              excludePid={initial?.pid}
              onChange={(pid, name) => {
                set({ spousePid: pid });
                setNames((n) => ({ ...n, spouse: name }));
              }}
            />
          </label>

          <div className="form-row">
            <label className="field grow">
              <span>Sibling number</span>
              <input
                className="input"
                type="number"
                min={1}
                max={1000}
                value={draft.siblingNumber ?? ""}
                onChange={(e) =>
                  set({ siblingNumber: e.target.value ? Number(e.target.value) : null })
                }
              />
            </label>
            <label className="field grow">
              <span>Identity confirmed</span>
              <select
                className="input"
                value={
                  draft.identity === null || draft.identity === undefined
                    ? ""
                    : draft.identity
                      ? "yes"
                      : "no"
                }
                onChange={(e) =>
                  set({ identity: e.target.value === "" ? null : e.target.value === "yes" })
                }
              >
                <option value="">Unknown</option>
                <option value="yes">Yes</option>
                <option value="no">No</option>
              </select>
            </label>
          </div>
          <label className="field">
            <span>Comment</span>
            <textarea
              className="input"
              rows={3}
              value={draft.comment ?? ""}
              onChange={(e) => set({ comment: e.target.value || null })}
            />
          </label>
        </div>
      </details>

      <MutationError error={save.error || remove.error} />

      <div className="person-form-actions">
        <button
          type="submit"
          className="btn btn-primary"
          style={{ flex: 1 }}
          disabled={
            !draft.name?.trim() ||
            save.isPending ||
            remove.isPending ||
            (mode === "edit" && !changed.length)
          }
        >
          {save.isPending ? "Saving…" : mode === "create" ? "Add person" : "Save changes"}
        </button>
        <button type="button" className="btn" onClick={onCancel}>
          Cancel
        </button>
      </div>

      {mode === "edit" && (
        <button
          type="button"
          disabled={remove.isPending || save.isPending}
          className="btn btn-danger btn-sm"
          style={{ alignSelf: "flex-start" }}
          onClick={() => {
            if (confirm(`Delete ${initial?.name}? You can restore this from History.`))
              remove.mutate();
          }}
        >
          <IconLabel name="delete" size={14}>
            Delete person
          </IconLabel>
        </button>
      )}
    </form>
  );
}
