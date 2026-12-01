export type CustomFieldKind = "text" | "longText" | "number" | "date" | "boolean" | "choice";
export type CustomFieldValue = string | number | boolean;
export interface FieldDefinition {
  id: string;
  name: string;
  kind: CustomFieldKind;
  options: { id: string; label: string }[];
}
export interface PersonCustomField extends FieldDefinition {
  value: CustomFieldValue | null;
}
export interface FieldValueRow {
  pid: string;
  fieldId: string;
  value: CustomFieldValue;
}
export type NameKind =
  "birth" | "married" | "adopted" | "nickname" | "alternate script" | "transliteration" | "other";
export interface PersonName {
  id: string;
  pid: string;
  name: string;
  kind: NameKind;
  language: string;
  script: string;
  usedFrom: string;
  usedUntil: string;
}
export type EventKind =
  | "birth"
  | "naming"
  | "adoption"
  | "residence"
  | "migration"
  | "household"
  | "education"
  | "occupation"
  | "marriage"
  | "death"
  | "funeral"
  | "burial"
  | "cremation"
  | "other";
export interface SourceReference {
  sourceId: string;
  locator: string;
}
export interface LifeEvent {
  id: string;
  pid: string;
  kind: EventKind;
  title: string;
  date: string;
  endDate: string;
  place: string;
  description: string;
  preferred: boolean;
  preferenceReason: string;
  participants: { pid: string; role: string }[];
  evidence: SourceReference[];
}
export interface ChronologyEntry {
  id: string;
  pid: string;
  name: string;
  title: string;
  date: string;
  endDate: string;
  place: string;
  sortDate: string | null;
  precision:
    | "day"
    | "month"
    | "year"
    | "before"
    | "after"
    | "approximate"
    | "range"
    | "unparsed"
    | "unknown";
  preferred: boolean;
}
export type SocialLinkKind = "adoptive" | "step" | "foster" | "guardian";
export interface FamilyLink {
  id: string;
  parentPid: string;
  parentName: string;
  childPid: string;
  childName: string;
  kind: SocialLinkKind;
  startDate: string;
  endDate: string;
  note: string;
  sourceId: string | null;
}
export interface ResearchNote {
  id: string;
  pid: string;
  kind: "question" | "story";
  title: string;
  body: string;
  conclusion: string;
  status: "open" | "resolved";
  language: string;
  narrator: string;
  recorder: string;
  recordedOn: string;
  evidence: SourceReference[];
}

export interface SourceUse {
  recordId: string;
  pid: string;
  name: string;
  label: string;
  locator: string;
  section: "life" | "family" | "evidence";
}
