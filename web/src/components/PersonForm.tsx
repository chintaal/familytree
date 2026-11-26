import { useState } from "react";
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
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; color?: string }[];
}) {
  return (
    <div className="seg" style={{ width: "100%" }}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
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
  const [draft, setDraft] = useState<Partial<Person>>(() => ({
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
  const [names, setNames] = useState({
    father: initial?.fatherName ?? null,
    mother: initial?.motherName ?? null,
    spouse: initial?.spouseName ?? null,
  });

  const set = (patch: Partial<Person>) => setDraft((d) => ({ ...d, ...patch }));
  const refreshAll = () => qc.invalidateQueries();

  const save = useMutation({
    mutationFn: async () => {
      if (mode === "create") return api.createPerson(draft);
      return api.updatePerson(initial!.pid, draft);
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
        if (draft.name?.trim()) save.mutate();
      }}
      style={{ display: "flex", flexDirection: "column", gap: 14 }}
    >
      <label className="field">
        <span>Full name</span>
        <input
          className="input"
          autoFocus
          value={draft.name ?? ""}
          placeholder="e.g. Anita Sharma"
          onChange={(e) => set({ name: e.target.value })}
        />
      </label>

      <label className="field">
        <span>Gender</span>
        <Seg<Gender>
          value={(draft.gender ?? "U") as Gender}
          onChange={(v) => set({ gender: v })}
          options={[
            { value: "M", label: "Male", color: "var(--color-male)" },
            { value: "F", label: "Female", color: "var(--color-female)" },
            { value: "U", label: "Unknown" },
          ]}
        />
      </label>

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

      <label className="field">
        <span>Living status</span>
        <Seg<string>
          value={aliveValue}
          onChange={(v) => set({ alive: v === "U" ? null : v === "Y" })}
          options={[
            { value: "Y", label: "Living", color: "var(--color-good)" },
            { value: "N", label: "Deceased" },
            { value: "U", label: "Unknown" },
          ]}
        />
      </label>

      <hr className="divider" />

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
            onChange={(e) => set({ siblingNumber: e.target.value ? Number(e.target.value) : null })}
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

      <MutationError error={save.error || remove.error} />

      <div style={{ display: "flex", gap: 10, marginTop: 4 }}>
        <button
          type="submit"
          className="btn btn-primary"
          style={{ flex: 1 }}
          disabled={!draft.name?.trim() || save.isPending}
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
