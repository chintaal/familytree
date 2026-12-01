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
  ImportColumns,
  ImportTarget,
  PrivateCopyPreview,
  RestorePreview,
  ImportMode,
  TransferFormat,
  ClusterSummary,
  KinshipRollups,
  SubtreeStats,
  MarriageRow,
  PersonIndexRow,
  Attachment,
  Album,
  Photo,
  PhotoDetails,
  PhotoTag,
  PhotoRect,
  Portrait,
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

import { recordApi } from "./recordApi.ts";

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
  ...recordApi(get, send),
  history: () => sendFeature<HistoryEntry[]>("/history"),
  previewRestore: (id: number) => get<RestorePreview>(`/history/${id}/preview`),
  restore: ({ id, token, scope }: { id: number; token: string; scope: "family" | "person" }) =>
    sendFeature(`/history/${id}/restore`, "POST", { confirm: true, token, scope }),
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
  patchPerson: (pid: string, changes: Partial<Person>, previous: Partial<Person>) =>
    send<PersonView>(`/persons/${enc(pid)}`, "PATCH", { changes, previous }),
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
  importColumns: (file: File) => uploadTransfer<ImportColumns>(file, {}, "/import/columns"),
  previewImport: (file: File, mode: ImportMode, mapping?: (ImportTarget | null)[]) =>
    uploadTransfer<ImportPreview>(file, {
      preview: "true",
      mode,
      ...(mapping ? { mapping: JSON.stringify(mapping) } : {}),
    }),
  importFile: (file: File, token: string, mode: ImportMode, mapping?: (ImportTarget | null)[]) =>
    uploadTransfer<ImportReport>(file, {
      token,
      confirm: "true",
      mode,
      ...(mapping ? { mapping: JSON.stringify(mapping) } : {}),
    }),
  undoImport: (historyId: number, token: string) =>
    send<{ restored: boolean }>("/import/undo", "POST", { historyId, token }),
  exportUrl: (format: TransferFormat) => `${BASE}/export?format=${encodeURIComponent(format)}`,
  downloadExport: (format: TransferFormat) =>
    downloadFile(
      `/export?format=${enc(format)}`,
      `family-tree.${format === "gedcom" ? "ged" : format}`,
    ),
  privateCopy: () => get<PrivateCopyPreview>("/private-copy/preview"),
  downloadPrivateCopy: (token: string) =>
    downloadFile(`/private-copy/download?token=${enc(token)}`, "deceased-family-register.csv"),
};

async function downloadFile(path: string, fallbackName: string) {
  const res = await fetch(BASE + path);
  if (!res.ok)
    throw new Error((await res.json().catch(() => ({}))).error ?? `Export failed (${res.status})`);
  const blob = await res.blob();
  const filename =
    /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") ?? "")?.[1] ?? fallbackName;
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
}

async function uploadTransfer<T>(
  file: File,
  fields: Record<string, string>,
  path = "/import",
): Promise<T> {
  const fd = new FormData();
  fd.append("file", file);
  for (const [key, value] of Object.entries(fields)) fd.append(key, value);
  const res = await fetch(BASE + path, { method: "POST", body: fd });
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

export const photoApi = {
  chartPortraits: () => get<{ pid: string; portrait: Portrait }[]>("/portraits"),
  photos: (pid?: string) => get<Photo[]>(`/photos${qs({ pid })}`),
  albums: () => get<Album[]>("/albums"),
  createAlbum: (title: string) => send<Album>("/albums", "POST", { title }),
  deleteAlbum: (id: string) => send(`/albums/${enc(id)}`, "DELETE"),
  details: (id: string, data: PhotoDetails) => send(`/photos/${enc(id)}/details`, "PUT", data),
  addTag: (id: string, data: Omit<PhotoTag, "id">) => send(`/photos/${enc(id)}/tags`, "POST", data),
  removeTag: (id: string, tagId: string) => send(`/photos/${enc(id)}/tags/${enc(tagId)}`, "DELETE"),
  link: (id: string, kind: "event" | "album", linked: string, add: boolean) =>
    send(`/photos/${enc(id)}/links/${kind}/${enc(linked)}`, add ? "PUT" : "DELETE"),
  portrait: (pid: string) => get<Portrait | null>(`/persons/${enc(pid)}/portrait`),
  setPortrait: (pid: string, attachmentId: string | null, crop: PhotoRect | null) =>
    send(`/persons/${enc(pid)}/portrait`, "PUT", { attachmentId, crop }),
  previewUrl: (id: string, reading = false) =>
    `/api/photos/${enc(id)}/preview${reading ? "?size=reading" : ""}`,
  portraitUrl: (pid: string, portrait: Portrait) =>
    `/api/persons/${enc(pid)}/portrait/image?frame=${enc(JSON.stringify(portrait))}`,
};
