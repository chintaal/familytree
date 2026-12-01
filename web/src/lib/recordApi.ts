import type {
  SourceUse,
  ChronologyEntry,
  CustomFieldKind,
  CustomFieldValue,
  FieldDefinition,
  FieldValueRow,
  PersonCustomField,
  PersonName,
  LifeEvent,
  FamilyLink,
  ResearchNote,
} from "@ft/shared";
type Get = <T>(path: string) => Promise<T>;
type Send = <T>(path: string, method: string, body?: unknown) => Promise<T>;
export function recordApi(get: Get, send: Send) {
  const base = (pid: string, collection: string) =>
    `/persons/${encodeURIComponent(pid)}/${collection}`;
  function collection<T>(name: string) {
    return {
      list: (pid: string) => get<T[]>(base(pid, name)),
      save: (pid: string, body: Omit<T, "id" | "pid" | "parentName" | "childName">, id?: string) =>
        send<{ id: string }>(
          base(pid, name) + (id ? "/" + encodeURIComponent(id) : ""),
          id ? "PUT" : "POST",
          body,
        ),
      remove: (pid: string, id: string) =>
        send(base(pid, name) + "/" + encodeURIComponent(id), "DELETE"),
    };
  }
  return {
    customFields: (pid: string) => get<PersonCustomField[]>(base(pid, "custom-fields")),
    fieldCatalog: () => get<FieldDefinition[]>("/custom-fields"),
    fieldValues: () => get<FieldValueRow[]>("/custom-values"),
    createCustomField: (body: { name: string; kind: CustomFieldKind; options: string[] }) =>
      send<FieldDefinition>("/custom-fields", "POST", body),
    setCustomValue: (
      pid: string,
      id: string,
      value: CustomFieldValue | null,
      previous: CustomFieldValue | null,
    ) =>
      send<PersonCustomField>(base(pid, "custom-fields") + "/" + encodeURIComponent(id), "PUT", {
        value,
        previous,
      }),
    names: collection<PersonName>("names"),
    events: collection<LifeEvent>("events"),
    familyLinks: collection<FamilyLink>("family-links"),
    research: collection<ResearchNote>("research"),
    lifeEvents: () => get<LifeEvent[]>("/life-events"),
    sourceUses: (id: string) => get<SourceUse[]>("/sources/" + encodeURIComponent(id) + "/uses"),
    chronology: () => get<ChronologyEntry[]>("/chronology"),
  };
}
