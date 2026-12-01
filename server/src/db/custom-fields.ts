import type {
  FieldDefinition,
  CustomFieldValue,
  PersonCustomField,
  FieldValueRow,
} from "@ft/shared";
import { db } from "./db.ts";

type FieldRow = Omit<FieldDefinition, "options">;
export function fieldCatalog(): FieldDefinition[] {
  const definitions = db()
    .prepare("SELECT id, name, kind FROM field_definition ORDER BY name_key")
    .all() as unknown as FieldRow[];
  const options = db()
    .prepare("SELECT field_id AS fieldId, id, label FROM field_option ORDER BY field_id,position")
    .all() as unknown as { fieldId: string; id: string; label: string }[];
  const byField = new Map<string, FieldDefinition["options"]>();
  for (const option of options) {
    const list = byField.get(option.fieldId) ?? [];
    list.push({ id: option.id, label: option.label });
    byField.set(option.fieldId, list);
  }
  return definitions.map((field) => ({ ...field, options: byField.get(field.id) ?? [] }));
}
export function addCustomField(field: FieldDefinition): boolean {
  const result = db()
    .prepare(
      "INSERT INTO field_definition(id,name,name_key,kind) VALUES(?,?,?,?) ON CONFLICT(name_key) DO NOTHING",
    )
    .run(field.id, field.name, field.name.normalize("NFKC").toLowerCase(), field.kind);
  if (!result.changes) return false;
  const add = db().prepare("INSERT INTO field_option(field_id,id,label,position) VALUES(?,?,?,?)");
  field.options.forEach((opt, index) => add.run(field.id, opt.id, opt.label, index));
  return true;
}
export function fieldValues(pid?: string): FieldValueRow[] {
  const columns =
    "SELECT pid,field_id AS fieldId,scalar,option_id AS optionId FROM person_field_value";
  const rows = (pid === undefined
    ? db().prepare(columns).all()
    : db()
        .prepare(columns + " WHERE pid=?")
        .all(pid)) as unknown as {
    pid: string;
    fieldId: string;
    scalar: string | null;
    optionId: string | null;
  }[];
  return rows.map((row) => ({
    pid: row.pid,
    fieldId: row.fieldId,
    value: row.optionId ?? JSON.parse(row.scalar!),
  }));
}
export function personCustomFields(pid: string): PersonCustomField[] {
  const values = new Map(fieldValues(pid).map((row) => [row.fieldId, row.value]));
  return fieldCatalog().map((field) => ({ ...field, value: values.get(field.id) ?? null }));
}
export function setFieldValue(pid: string, field: FieldDefinition, value: CustomFieldValue | null) {
  if (value === null) {
    db().prepare("DELETE FROM person_field_value WHERE pid=? AND field_id=?").run(pid, field.id);
    return;
  }
  const choice = field.kind === "choice";
  db()
    .prepare(
      `INSERT INTO person_field_value(pid,field_id,scalar,option_id) VALUES(?,?,?,?)
    ON CONFLICT(pid,field_id) DO UPDATE SET scalar=excluded.scalar,option_id=excluded.option_id`,
    )
    .run(pid, field.id, choice ? null : JSON.stringify(value), choice ? String(value) : null);
}
