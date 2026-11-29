import type { FieldDefinition, FieldValueRow, Person } from "@ft/shared";
import { genderLabel } from "./format.ts";

export const baseColumns = [
  { id: "dob", name: "Born" },
  { id: "place", name: "Place" },
  { id: "whoseSide", name: "Branch" },
  { id: "alive", name: "Status" },
  { id: "gender", name: "Gender" },
  { id: "siblingNumber", name: "Sibling number" },
  { id: "identity", name: "Identity confirmed" },
  { id: "comment", name: "Comment" },
];
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

export function directoryFields(definitions: FieldDefinition[], values: FieldValueRow[]) {
  const definitionsById = new Map(definitions.map((d) => [d.id, d]));
  const byPerson = new Map<string, Map<string, FieldValueRow["value"]>>();
  const optionLabels = new Map<string, Map<string, string>>();
  for (const definition of definitions)
    optionLabels.set(definition.id, new Map(definition.options.map((o) => [o.id, o.label])));
  for (const { pid, fieldId, value } of values) {
    const row = byPerson.get(pid) ?? new Map<string, FieldValueRow["value"]>();
    row.set(fieldId, value);
    byPerson.set(pid, row);
  }
  return (person: Person, column: string): string | number | null => {
    if (column.startsWith("custom.")) {
      const id = column.slice(7);
      const value = byPerson.get(person.pid)?.get(id);
      if (value === undefined) return null;
      if (typeof value === "boolean") return value ? "Yes" : "No";
      if (definitionsById.get(id)?.kind === "choice")
        return optionLabels.get(id)?.get(String(value)) ?? String(value);
      return value;
    }
    switch (column) {
      case "name":
        return person.name;
      case "pid":
        return person.pid;
      case "alive":
        return person.alive === null ? null : person.alive ? "Living" : "Deceased";
      case "identity":
        return person.identity === null ? null : person.identity ? "Yes" : "No";
      case "gender":
        return genderLabel(person.gender);
      case "siblingNumber":
      case "comment":
      case "dob":
      case "whoseSide":
      case "place":
        return person[column];
      default:
        return null;
    }
  };
}

export interface DirectoryFilter {
  search: string;
  status: string;
  sort: string;
  descending: boolean;
  field: string;
  match: string;
  missing: boolean;
}
export function directoryRows(
  people: Person[],
  cell: ReturnType<typeof directoryFields>,
  options: DirectoryFilter,
  aliases?: Set<string>,
) {
  const q = options.search.trim().toLocaleLowerCase();
  const match = options.match.trim().toLocaleLowerCase();
  const rows = people.filter((person) => {
    if (
      q &&
      !aliases?.has(person.pid) &&
      ![person.name, person.pid, person.place, person.whoseSide].some((v) =>
        v?.toLocaleLowerCase().includes(q),
      )
    )
      return false;
    const status = person.alive === null ? "unknown" : person.alive ? "living" : "deceased";
    if (options.status && options.status !== status) return false;
    if (!options.field) return true;
    const value = cell(person, options.field);
    if (options.missing) return value === null;
    if (typeof value === "number" && match) return value === Number(match);
    return value !== null && String(value).toLocaleLowerCase().includes(match);
  });
  return rows.sort((a, b) => {
    const left = cell(a, options.sort),
      right = cell(b, options.sort);
    if (left === null && right !== null) return 1;
    if (right === null && left !== null) return -1;
    const diff =
      typeof left === "number" && typeof right === "number"
        ? left - right
        : collator.compare(String(left ?? ""), String(right ?? ""));
    return (options.descending ? -diff : diff) || collator.compare(a.pid, b.pid);
  });
}
