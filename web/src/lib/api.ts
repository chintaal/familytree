import type {
  Person,
  PersonView,
  TreeNode,
  AncestorNode,
  Stats,
  QualityReport,
  RelationshipResult,
  CousinEntry,
  GraphData,
  ImportReport,
} from "@ft/shared";

const BASE = "/api";

async function get<T>(path: string): Promise<T> {
  const res = await fetch(BASE + path);
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  return res.json() as Promise<T>;
}

async function send<T>(path: string, method: string, body?: unknown): Promise<T> {
  const res = await fetch(BASE + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  return res.json() as Promise<T>;
}

export interface Relatives {
  self: Person;
  father: Person | null;
  mother: Person | null;
  spouses: Person[];
  children: Person[];
  siblings: Person[];
}

export const api = {
  meta: () => get<{ sourceFilename: string | null; importedAt: string | null; persons: number }>("/meta"),
  persons: (q?: string) => get<Person[]>(`/persons${q ? `?q=${encodeURIComponent(q)}` : ""}`),
  person: (pid: string) => get<PersonView>(`/persons/${pid}`),
  relatives: (pid: string) => get<Relatives>(`/persons/${pid}/relatives`),
  createPerson: (p: Partial<Person>) => send<PersonView>("/persons", "POST", p),
  updatePerson: (pid: string, p: Partial<Person>) => send<PersonView>(`/persons/${pid}`, "PUT", p),
  deletePerson: (pid: string) => send<{ deleted: boolean }>(`/persons/${pid}`, "DELETE"),
  tree: (pid: string, depth = 6) => get<TreeNode>(`/tree/${pid}?depth=${depth}`),
  ancestors: (pid: string, gen = 6) => get<AncestorNode>(`/ancestors/${pid}?gen=${gen}`),
  cousins: (pid: string) => get<CousinEntry[]>(`/cousins/${pid}`),
  relationship: (from: string, to: string) =>
    get<RelationshipResult>(`/relationship?from=${from}&to=${to}`),
  stats: () => get<Stats>("/stats"),
  quality: () => get<QualityReport>("/quality"),
  graph: (side?: string) => get<GraphData>(`/graph${side ? `?side=${encodeURIComponent(side)}` : ""}`),
  importFile: async (file: File): Promise<ImportReport> => {
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch(`${BASE}/import`, { method: "POST", body: fd });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? res.statusText);
    return res.json();
  },
  exportUrl: (format: string) => `${BASE}/export?format=${format}`,
};
