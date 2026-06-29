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
  generation: number; // 0 = self, 1 = parents, ...
  father: AncestorNode | null;
  mother: AncestorNode | null;
}

export interface GraphData {
  nodes: { id: string; label: string; gender: Gender; side: string | null; alive: boolean | null; dob: string | null }[];
  edges: { id: string; source: string; target: string; kind: "parent" | "spouse" }[];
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
}

export interface ExportOptions {
  format: "xlsm" | "xlsx" | "csv" | "gedcom";
}
