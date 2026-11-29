// Shared type contracts between server and web.
// IMPORTANT: types-only. Both sides import these with `import type`, so this file
// is fully erased at runtime (Node type-stripping never loads it, Vite tree-shakes it).

export type Gender = "M" | "F" | "U";

export interface Person {
  pid: string; // external id, e.g. "P0001"
  sortOrder: number | null;
  name: string;
  gender: Gender;
  dob: string | null; // ISO date or partial; null when unknown
  fatherPid: string | null; // null when DNA/unknown
  motherPid: string | null;
  spousePid: string | null; // primary spouse (convenience; full set in marriages)
  siblingNumber: number | null;
  identity: boolean | null;
  alive: boolean | null;
  whoseSide: string | null; // branch tag: DP / BVA / ...
  place: string | null;
  comment: string | null;
}

export interface Marriage {
  id: number;
  partnerA: string;
  partnerB: string;
  isPrimary: boolean;
  date: string | null;
  place: string | null;
  status: string | null;
}

/** A person plus derived/denormalized convenience fields for the UI. */
export interface PersonView extends Person {
  fatherName: string | null;
  motherName: string | null;
  spouseName: string | null;
  childrenPids: string[];
  kidsCount: number;
  generation: number;
  clusterId: number;
}

export interface TreeNode {
  pid: string;
  name: string;
  gender: Gender;
  alive: boolean | null;
  dob: string | null;
  spouse: { pid: string; name: string; gender: Gender } | null;
  depth: number;
  children: TreeNode[];
}

export interface AncestorNode {
  pid: string;
  name: string;
  gender: Gender;
  dob: string | null;
  alive: boolean | null;
  generation: number; // 0 = self, 1 = parents, ...
  father: AncestorNode | null;
  mother: AncestorNode | null;
}

export interface GraphData {
  nodes: {
    id: string;
    label: string;
    gender: Gender;
    side: string | null;
    alive: boolean | null;
    dob: string | null;
    generation: number;
    clusterId: number;
  }[];
  edges: { id: string; source: string; target: string; kind: "parent" | "spouse" }[];
}

/** A connected component of the family forest (blood + marriage edges). */
export interface ClusterSummary {
  id: number; // also used as the deterministic color index (0 = largest cluster)
  size: number;
  label: string;
  sides: string[]; // distinct whoseSide tags present in the cluster
  rootPids: string[]; // members with no parents recorded
  maxGeneration: number;
  colorIndex: number; // == id; kept as a separate field for readability at call sites
}

export interface RollupGroup {
  count: number;
  pids: string[];
}

export interface DescendantDepthEntry {
  depth: number; // 1 = children, 2 = grandchildren, ...
  label: string;
  count: number;
  pids: string[];
}

export interface CousinDegreeEntry {
  degree: number; // 1 = first cousin
  removed: number;
  count: number;
  pids: string[];
}

/** Full kinship roll-up for one person: every category of relative, counted and listed. */
export interface KinshipRollups {
  pid: string;
  generation: number;
  clusterId: number;
  clusterSize: number;
  children: RollupGroup;
  descendantsByDepth: DescendantDepthEntry[];
  totalDescendants: number;
  siblings: RollupGroup;
  halfSiblings: RollupGroup;
  niecesNephews: RollupGroup;
  unclesAunts: RollupGroup;
  grandUnclesAunts: RollupGroup;
  cousinsByDegree: CousinDegreeEntry[];
  totalCousins: number;
  spouses: RollupGroup;
  inLaws: RollupGroup;
  totalAncestors: number;
}

export interface SubtreeStats {
  pid: string;
  totalDescendants: number;
  byGeneration: { generation: number; count: number }[];
  byGender: { male: number; female: number; unknown: number };
  livingCount: number;
  deceasedCount: number;
  sides: string[];
  maxDepth: number;
}

/** Minimal per-person lookup row, used by the web app to color any view by family/generation. */
export interface PersonIndexRow {
  pid: string;
  generation: number;
  clusterId: number;
}

export interface MarriageRow {
  date: string | null;
  place: string | null;
  status: string | null;
  id: number;
  partnerA: string;
  partnerB: string;
  isPrimary: boolean;
  sideA: string | null;
  sideB: string | null;
  clusterId: number | null;
}

export interface RelationshipResult {
  from: string;
  to: string;
  found: boolean;
  label: string; // human-readable, e.g. "first cousins" / "grandfather"
  path: { pid: string; name: string; via: string }[];
}

export interface CousinEntry {
  pid: string;
  name: string;
  degree: number; // 1 = first cousin
  removed: number; // generations removed
  label: string;
}

export interface Stats {
  total: number;
  male: number;
  female: number;
  unknown: number;
  alive: number;
  deceased: number;
  roots: number;
  maxGenerationDepth: number;
  bySide: { side: string; count: number }[];
  byGeneration: { generation: number; count: number }[];
}

export interface QualityReport {
  missingGender: string[];
  missingDob: string[];
  missingPlace: string[];
  orphanParentRefs: { pid: string; missing: string }[]; // references a non-existent parent
  cycles: string[][];
  duplicateNames: { name: string; pids: string[] }[];
  isolatedPeople: string[]; // no parents, no children, no spouse
}

export interface ImportReport {
  persons: number;
  marriages: number;
  warnings: string[];
  genderNormalized: number;
  parentsAsDna: number;
  durationMs: number;
  skippedRows?: number;
  historyId?: number;
  undoToken?: string;
  updates?: ImportUpdates;
}

export type TransferFormat = "xlsm" | "xlsx" | "csv" | "gedcom";
export type ImportMode = "replace" | "update";

export interface ImportUpdates {
  added: string[];
  changed: { pid: string; fields: (keyof Person)[] }[];
  unchanged: number;
  conflicts: string[];
}

export interface ImportUpdateSample {
  pid: string;
  name: string;
  changes: { field: keyof Person; before: string; after: string }[];
}

export interface ImportPreview {
  filename: string;
  format: TransferFormat;
  mode: ImportMode;
  token: string;
  report: ImportReport;
  currentPersons: number;
  sample: Person[];
  updateAddedSample?: Pick<Person, "pid" | "name">[];
  updateSample?: ImportUpdateSample[];
}

export interface ExportOptions {
  format: "xlsm" | "xlsx" | "csv" | "gedcom";
}

export interface Attachment {
  id: string;
  pid: string;
  filename: string;
  mime: string;
  size: number;
  caption: string;
  createdAt: string;
}

export type CitedClaim = "dob" | "place" | "fatherPid" | "motherPid";

export interface GenealogySource {
  id: string;
  title: string;
  details: string;
  attachmentId: string | null;
}

export interface Citation {
  id: string;
  pid: string;
  claim: CitedClaim;
  sourceId: string;
  locator: string;
  note: string;
}

export type CitationView = Citation & { claimValue: string };
export type CitationInput = Omit<CitationView, "pid" | "id">;

export interface HistoryEntry {
  id: number;
  at: string;
  summary: string;
}
export interface PlaceGroup {
  place: string;
  pids: string[];
  latitude: number | null;
  longitude: number | null;
}
export interface TimelineEntry {
  pid: string;
  name: string;
  date: string;
  place: string | null;
  year: number;
  month?: number;
  day?: number;
}
export interface Birthday {
  birthMonth: number;
  birthDay: number;
  pid: string;
  name: string;
  date: string;
  daysAway: number;
  age: number;
}
export interface MergePlan {
  token: string;
  target: Person;
  source: Person;
  merged: Person;
  conflicts: { field: string; label?: string; target: unknown; source: unknown }[];
  references: number;
}

export type * from "./records.ts";

export interface RestorePersonDiff {
  pid: string;
  name: string;
  action: "Add" | "Remove" | "Change";
  fields: { label: string; current: string; restored: string }[];
}

export interface RestorePreview {
  id: number;
  token: string;
  tables: { table: string; add: number; remove: number; change: number }[];
  people: RestorePersonDiff[];
  personUndo: {
    pid: string;
    fields: { label: string; current: string; previous: string }[];
  } | null;
  personReason: string;
}

export interface PrivateCopyPreview {
  token: string;
  rows: { name: string; birthYear: string }[];
  excluded: number;
  omitted: string[];
}

export type { Album, Photo, PhotoDetails, PhotoRect, PhotoTag, Portrait } from "./media.ts";

export type ImportTarget = Exclude<keyof Person, "spousePid">;
export interface ImportColumns {
  columns: { label: string; suggested: ImportTarget | null }[];
  targets: { key: ImportTarget; label: string }[];
}
