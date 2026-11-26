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
  ImportPreview,
  ImportMode,
  TransferFormat,
  ClusterSummary,
  KinshipRollups,
  SubtreeStats,
  MarriageRow,
  PersonIndexRow,
  Attachment,
  CitationView,
  CitationInput,
  GenealogySource,
  Birthday,
  HistoryEntry,
  Marriage,
  MergePlan,
  PlaceGroup,
  TimelineEntry,
} from "@ft/shared";

const BASE = "/api";
const enc = encodeURIComponent;
async function responseData<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = data.error;
    const message =
      typeof error === "string"
        ? error
        : error?.fieldErrors
          ? Object.entries(error.fieldErrors)
              .map(([field, messages]) => `${field}: ${(messages as string[]).join(", ")}`)
              .join("; ")
          : `${res.status} ${res.statusText}`;
    throw new Error(message || "Could not complete the request");
  }
  return data as T;
}

async function get<T>(path: string): Promise<T> {
  const res = await fetch(BASE + path);
  return responseData<T>(res);
}

async function send<T>(path: string, method: string, body?: unknown): Promise<T> {
  const res = await fetch(BASE + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return responseData<T>(res);
}

export interface Relatives {
  self: Person;
  father: Person | null;
  mother: Person | null;
  spouses: Person[];
  children: Person[];
  siblings: Person[];
}

export interface GraphFilter {
  side?: string;
  cluster?: number;
  generation?: number;
}

export interface PersonFilter {
  q?: string;
  gender?: string;
  alive?: boolean;
  side?: string;
  generation?: number;
  hasChildren?: boolean;
  limit?: number;
}

function qs(params: object): string {
  const parts = Object.entries(params as Record<string, string | number | boolean | undefined>)
    .filter(([, v]) => v !== undefined && v !== "")
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
  return parts.length ? `?${parts.join("&")}` : "";
}

export const api = {
  history: () => sendFeature<HistoryEntry[]>("/history"),
  restore: (id: number) => sendFeature(`/history/${id}/restore`, "POST", { confirm: true }),
  mergePreview: (
    targetPid: string,
    sourcePid: string,
    choices: Record<string, "target" | "source"> = {},
  ) => sendFeature<MergePlan>("/merge/preview", "POST", { targetPid, sourcePid, choices }),
  merge: (
    targetPid: string,
    sourcePid: string,
    choices: Record<string, "target" | "source">,
    token: string,
  ) => sendFeature("/merge", "POST", { targetPid, sourcePid, choices, token, confirm: true }),
  attachments: (pid: string) => sendFeature<Attachment[]>(`/persons/${enc(pid)}/attachments`),
  sources: () => get<GenealogySource[]>("/sources"),
  saveSource: (body: Omit<GenealogySource, "id">, id?: string) =>
    send<GenealogySource>(id ? `/sources/${enc(id)}` : "/sources", id ? "PUT" : "POST", body),
  removeSource: (id: string) => send(`/sources/${enc(id)}`, "DELETE"),
  citations: (pid: string) => get<CitationView[]>(`/persons/${enc(pid)}/citations`),
  saveCitation: (pid: string, body: CitationInput, id?: string) =>
    send<CitationView>(
      `/persons/${enc(pid)}/citations${id ? `/${enc(id)}` : ""}`,
      id ? "PUT" : "POST",
      body,
    ),
  removeCitation: (pid: string, id: string) =>
    send(`/persons/${enc(pid)}/citations/${enc(id)}`, "DELETE"),
  upload: (pid: string, file: File, caption: string) => {
    const data = new FormData();
    data.append("file", file);
    data.append("caption", caption);
    return sendFeature<Attachment>(`/persons/${enc(pid)}/attachments`, "POST", data);
  },
  removeAttachment: (id: string) => sendFeature(`/attachments/${enc(id)}`, "DELETE"),
  caption: (id: string, caption: string) =>
    sendFeature(`/attachments/${enc(id)}`, "PATCH", { caption }),
  fileUrl: (id: string, inline = false) =>
    `/api/attachments/${enc(id)}/file${inline ? "?inline=1" : ""}`,
  saveMarriage: (body: Omit<Marriage, "id">) => sendFeature<Marriage>("/marriages", "POST", body),
  removeMarriage: (id: number) => sendFeature(`/marriages/${id}`, "DELETE"),
  places: () => sendFeature<PlaceGroup[]>("/places"),
  locate: (place: string, latitude: number, longitude: number) =>
    sendFeature("/places", "PUT", { place, latitude, longitude }),
  unlocate: (place: string) => sendFeature("/places", "DELETE", { place }),
  timeline: () => sendFeature<TimelineEntry[]>("/timeline"),
  birthdays: (on: string, days: number) =>
    sendFeature<Birthday[]>(`/birthdays?on=${on}&days=${days}`),
  backups: () => sendFeature<{ filename: string; size: number }[]>("/backups"),
  backup: () => sendFeature<{ filename: string }>("/backups", "POST"),

  meta: () =>
    get<{
      sourceFilename: string | null;
      importedAt: string | null;
      persons: number;
      dataVersion: number;
    }>("/meta"),
  persons: (filter?: string | PersonFilter) => {
    const f: PersonFilter = typeof filter === "string" ? { q: filter } : (filter ?? {});
    return get<Person[]>(`/persons${qs(f)}`);
  },
  person: (pid: string) => get<PersonView>(`/persons/${pid}`),
  relatives: (pid: string) => get<Relatives>(`/persons/${pid}/relatives`),
  rollups: (pid: string) => get<KinshipRollups>(`/persons/${pid}/rollups`),
  subtreeStats: (pid: string) => get<SubtreeStats>(`/subtree/${pid}/stats`),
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
  graph: (filter?: string | GraphFilter) => {
    const f: GraphFilter = typeof filter === "string" ? { side: filter } : (filter ?? {});
    return get<GraphData>(`/graph${qs(f)}`);
  },
  clusters: () => get<ClusterSummary[]>("/clusters"),
  personIndex: () => get<PersonIndexRow[]>("/person-index"),
  marriages: () => get<MarriageRow[]>("/marriages"),
  previewImport: (file: File, mode: ImportMode) =>
    uploadTransfer<ImportPreview>(file, { preview: "true", mode }),
  importFile: (file: File, token: string, mode: ImportMode) =>
    uploadTransfer<ImportReport>(file, { token, confirm: "true", mode }),
  undoImport: (historyId: number, token: string) =>
    send<{ restored: boolean }>("/import/undo", "POST", { historyId, token }),
  exportUrl: (format: TransferFormat) => `${BASE}/export?format=${encodeURIComponent(format)}`,
  downloadExport: async (format: TransferFormat) => {
    const res = await fetch(`${BASE}/export?format=${encodeURIComponent(format)}`);
    if (!res.ok)
      throw new Error(
        (await res.json().catch(() => ({}))).error ?? `Export failed (${res.status})`,
      );
    const blob = await res.blob();
    const filename =
      /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") ?? "")?.[1] ??
      `family-tree.${format === "gedcom" ? "ged" : format}`;
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return filename;
  },
};

async function uploadTransfer<T>(file: File, fields: Record<string, string>): Promise<T> {
  const fd = new FormData();
  fd.append("file", file);
  for (const [key, value] of Object.entries(fields)) fd.append(key, value);
  const res = await fetch(`${BASE}/import`, { method: "POST", body: fd });
  if (!res.ok)
    throw new Error((await res.json().catch(() => ({}))).error ?? `Import failed (${res.status})`);
  return res.json();
}

async function sendFeature<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  if (body instanceof FormData) {
    return responseData<T>(await fetch(BASE + path, { method, body }));
  }
  return method === "GET" ? get<T>(path) : send<T>(path, method, body);
}
