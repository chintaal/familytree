import { z } from "zod";
import type { ImportReport, Marriage, Person } from "@ft/shared";
import { MAX_UPLOAD_BYTES } from "../config.ts";
import { normalizeGedcomDate, parseDate } from "../services/dates.ts";
import {
  applyImport,
  relationshipWarnings,
  type ParsedImport,
  type TransferMarriage,
} from "./dataset.ts";

interface RecordNode {
  tag: string;
  value: string;
  id?: string;
  children: RecordNode[];
}
const metadata = z.object({
  pid: z.string().regex(/^[A-Za-z0-9_-]{1,100}$/),
  name: z.string().min(1),
  sortOrder: z.number().finite().nullable(),
  siblingNumber: z.number().finite().nullable(),
  identity: z.boolean().nullable(),
  alive: z.boolean().nullable(),
  whoseSide: z.string().nullable(),
  spousePid: z.string().nullable(),
  dob: z.string().nullable(),
  place: z.string().nullable(),
  comment: z.string().nullable(),
});
const marriageMetadata = z.object({ isPrimary: z.boolean(), status: z.string().nullable() });
function nodeText(n: RecordNode): string {
  return (
    n.value +
    n.children
      .filter((x) => x.tag === "CONT" || x.tag === "CONC")
      .map((x) => `${x.tag === "CONT" ? "\n" : ""}${nodeText(x)}`)
      .join("")
  );
}
const textOf = (n: RecordNode | undefined, tag: string): string => {
  const child = n?.children.find((r) => r.tag === tag);
  return child ? nodeText(child).replace(/@@/g, "@") : "";
};

/** UTF-8 GEDCOM 5.5.1 / 7: people, families, birth, residence, notes and marriage. */
export function parseGedcom(bytes: Uint8Array): ParsedImport {
  const start = Date.now();
  if (!bytes.length) throw new Error("The selected file is empty");
  if (bytes.length > MAX_UPLOAD_BYTES) throw new Error("File exceeds the 25 MB limit");
  const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes).replace(/^\uFEFF/, "");
  const roots: RecordNode[] = [],
    stack: RecordNode[] = [],
    warnings: string[] = [];
  const lines = text.split(/\r\n|\n|\r/);
  if (lines.length > 500000) throw new Error("GEDCOM exceeds 500,000 lines");
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    const m = /^(\d+) (?:@([^@]+)@ )?([A-Za-z0-9_]+)(?: (.*))?$/.exec(lines[i]);
    if (!m) throw new Error(`Invalid GEDCOM line ${i + 1}`);
    const level = Number(m[1]);
    if (level > 20 || level > stack.length)
      throw new Error(`Invalid nesting at GEDCOM line ${i + 1}`);
    const n: RecordNode = { id: m[2], tag: m[3].toUpperCase(), value: m[4] ?? "", children: [] };
    if (level === 0) roots.push(n);
    else stack[level - 1].children.push(n);
    stack.length = level;
    stack.push(n);
  }
  if (roots[0]?.tag !== "HEAD") throw new Error("GEDCOM header is missing");
  if (roots.at(-1)?.tag !== "TRLR")
    throw new Error("GEDCOM trailer is missing; the file may be incomplete");
  const encoding = textOf(roots[0], "CHAR");
  if (encoding && !["UTF-8", "ASCII"].includes(encoding.toUpperCase()))
    throw new Error(`Convert GEDCOM ${encoding} encoding to UTF-8 before importing`);
  const rootIds = new Set<string>();
  for (const r of roots)
    if (r.id) {
      if (rootIds.has(r.id)) throw new Error(`Duplicate GEDCOM identifier @${r.id}@`);
      rootIds.add(r.id);
    }
  const individuals = roots.filter((r) => r.tag === "INDI");
  if (!individuals.length || individuals.length > 50000)
    throw new Error("GEDCOM must contain 1–50,000 individuals");
  const people = new Map<string, Person>(),
    ids = new Map<string, string>(),
    meta = new Map<string, z.infer<typeof metadata>>();
  const used = new Set<string>();
  // Reserve valid IDs first, so generated identifiers never steal a later person's ID.
  for (const r of individuals) {
    const json = textOf(r, "_FT_PERSON");
    if (json) {
      try {
        meta.set(r.id!, metadata.parse(JSON.parse(json)));
      } catch {
        throw new Error(`Invalid Family Tree metadata for @${r.id}@`);
      }
    }
    const preferred = meta.get(r.id!)?.pid ?? r.id;
    if (preferred && /^[A-Za-z0-9_-]{1,100}$/.test(preferred)) {
      if (used.has(preferred)) throw new Error(`Duplicate Person ID ${preferred} in GEDCOM`);
      used.add(preferred);
      ids.set(r.id!, preferred);
    }
  }
  for (const [i, r] of individuals.entries()) {
    if (!r.id) throw new Error("GEDCOM individual identifier is missing");
    if (ids.has(r.id)) continue;
    let pid = `G${i + 1}`;
    while (used.has(pid)) pid = `G_${pid}`;
    ids.set(r.id, pid);
    used.add(pid);
    warnings.push(`GEDCOM identifier @${r.id}@ was mapped to ${pid}.`);
  }
  let unsupported = 0;
  for (const r of individuals) {
    const pid = ids.get(r.id!)!;
    const birth = r.children.find((n) => n.tag === "BIRT");
    const sex = textOf(r, "SEX").toUpperCase();
    const notes = r.children
      .filter((n) => n.tag === "NOTE")
      .map((n) => nodeText(n).replace(/@@/g, "@"))
      .join("\n");
    for (const n of r.children)
      if (
        ![
          "NAME",
          "SEX",
          "BIRT",
          "DEAT",
          "RESI",
          "NOTE",
          "FAMC",
          "FAMS",
          "_SIDE",
          "_ALIVE",
          "_FT_PERSON",
        ].includes(n.tag)
      )
        unsupported++;
    const saved = meta.get(r.id!);
    people.set(pid, {
      pid,
      sortOrder: saved ? saved.sortOrder : people.size + 1,
      name: saved?.name ?? (textOf(r, "NAME").replace(/\//g, "").trim() || pid),
      gender: sex === "M" || sex === "F" ? sex : "U",
      dob: saved ? saved.dob : normalizeGedcomDate(textOf(birth, "DATE")) || null,
      fatherPid: null,
      motherPid: null,
      spousePid: null,
      siblingNumber: saved?.siblingNumber ?? null,
      identity: saved?.identity ?? null,
      alive: saved
        ? saved.alive
        : r.children.some((n) => n.tag === "DEAT" && (n.value !== "N" || n.children.length))
          ? false
          : textOf(r, "_ALIVE") === "Y"
            ? true
            : null,
      whoseSide: saved ? saved.whoseSide : textOf(r, "_SIDE") || null,
      place: saved
        ? saved.place
        : textOf(
            r.children.find((n) => n.tag === "RESI"),
            "PLAC",
          ) ||
          textOf(birth, "PLAC") ||
          null,
      comment: saved ? saved.comment : notes || null,
    });
  }
  const lookup = (value: string): string | null => {
    if (!value) return null;
    const raw = /^@(.+)@$/.exec(value)?.[1];
    const pid = raw && ids.get(raw);
    if (!pid) warnings.push(`Unresolved individual ${value} — link omitted.`);
    return pid || null;
  };
  const marriages = new Map<string, TransferMarriage>(),
    parentFamilies = new Set<string>();
  for (const fam of roots.filter((r) => r.tag === "FAM")) {
    const father = lookup(textOf(fam, "HUSB")),
      mother = lookup(textOf(fam, "WIFE"));
    const extension = textOf(fam, "_FT_MARRIAGE");
    if (father && mother && father !== mother && extension !== "false") {
      const event = fam.children.find((r) => r.tag === "MARR");
      const [partnerA, partnerB] = [father, mother].sort();
      let details: z.infer<typeof marriageMetadata> | undefined;
      if (extension) {
        try {
          details = marriageMetadata.parse(JSON.parse(extension));
        } catch {
          throw new Error(`Invalid marriage metadata in @${fam.id}@`);
        }
      }
      const key = `${partnerA}|${partnerB}`;
      if (marriages.has(key))
        warnings.push(
          `Multiple families describe ${partnerA} and ${partnerB}; kept the first marriage details.`,
        );
      else
        marriages.set(key, {
          partnerA,
          partnerB,
          isPrimary: details?.isPrimary ?? true,
          date: normalizeGedcomDate(textOf(event, "DATE")) || null,
          place: textOf(event, "PLAC") || null,
          status: details
            ? details.status
            : fam.children.some((r) => r.tag === "DIV")
              ? "divorced"
              : null,
        });
      if (!people.get(father)!.spousePid) people.get(father)!.spousePid = mother;
      if (!people.get(mother)!.spousePid) people.get(mother)!.spousePid = father;
    } else if (father && father === mother)
      warnings.push(
        `Family @${fam.id}@ uses the same person as both parents; review parent links.`,
      );
    for (const child of fam.children.filter((r) => r.tag === "CHIL")) {
      const pid = lookup(child.value);
      if (!pid) continue;
      if (parentFamilies.has(pid)) {
        warnings.push(`${pid}: multiple parent families; kept the first.`);
        continue;
      }
      parentFamilies.add(pid);
      const p = people.get(pid)!;
      p.fatherPid = father === pid ? null : father;
      p.motherPid = mother === pid ? null : mother;
      if (father === pid || mother === pid)
        warnings.push(`${pid}: self parent reference — dropped.`);
    }
  }
  for (const [id, saved] of meta) {
    const p = people.get(ids.get(id)!)!;
    if (saved.spousePid && (!people.has(saved.spousePid) || saved.spousePid === p.pid)) {
      warnings.push(`${p.pid}: primary spouse ${saved.spousePid} not found — dropped.`);
      p.spousePid = null;
    } else p.spousePid = saved.spousePid;
  }
  if (unsupported || roots.some((r) => !["HEAD", "TRLR", "INDI", "FAM"].includes(r.tag)))
    warnings.push(
      "Sources, media and unsupported GEDCOM records are omitted; keep the original file for those details.",
    );
  relationshipWarnings([...people.values()], warnings);
  return {
    people: [...people.values()],
    marriages: [...marriages.values()].sort(
      (a, b) => a.partnerA.localeCompare(b.partnerA) || a.partnerB.localeCompare(b.partnerB),
    ),
    format: "gedcom",
    report: {
      persons: people.size,
      marriages: marriages.size,
      warnings,
      genderNormalized: 0,
      parentsAsDna: 0,
      skippedRows: 0,
      durationMs: Date.now() - start,
    },
  };
}
export function importGedcom(bytes: Uint8Array, filename: string, preview = false): ImportReport {
  const parsed = parseGedcom(bytes);
  return preview ? parsed.report : applyImport(parsed, filename);
}

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
function gedcomDate(value: string): string {
  const d = parseDate(value);
  return d
    ? `${d.day ? `${d.day} ` : ""}${d.month ? `${MONTHS[d.month - 1]} ` : ""}${d.year}`
    : value;
}
/** Keep physical lines under GEDCOM 5.5.1's byte limit, including UTF-8 names. */
function appendText(lines: string[], level: number, tag: string, value: string): void {
  const paragraphs = value.replace(/@/g, "@@").split(/\r\n|\r|\n/);
  for (const [i, paragraph] of paragraphs.entries()) {
    let prefix = i ? `${level + 1} CONT` : `${level} ${tag}`,
      chunk = "";
    for (const c of paragraph) {
      if (Buffer.byteLength(chunk + c, "utf8") > 200) {
        lines.push(`${prefix} ${chunk}`);
        prefix = `${level + 1} CONC`;
        chunk = "";
      }
      chunk += c;
    }
    lines.push(chunk ? `${prefix} ${chunk}` : prefix);
  }
}
export function writeGedcom(people: Person[], marriages: Marriage[]): string {
  const lines = [
    "0 HEAD",
    "1 SOUR FamilyTreeApp",
    "1 GEDC",
    "2 VERS 5.5.1",
    "2 FORM LINEAGE-LINKED",
    "1 CHAR UTF-8",
  ];
  const ids = new Map(people.map((p, i) => [p.pid, `I${i + 1}`]));
  interface Family {
    father: string | null;
    mother: string | null;
    children: string[];
    marriage?: Marriage;
  }
  const families = new Map<string, Family>();
  const key = (a: string | null, b: string | null) => `${a ?? ""}|${b ?? ""}`;
  for (const p of people)
    if (p.fatherPid || p.motherPid) {
      const k = key(p.fatherPid, p.motherPid);
      if (!families.has(k))
        families.set(k, { father: p.fatherPid, mother: p.motherPid, children: [] });
      families.get(k)!.children.push(p.pid);
    }
  for (const m of marriages) {
    let family =
      families.get(key(m.partnerA, m.partnerB)) ?? families.get(key(m.partnerB, m.partnerA));
    if (!family) {
      const a = people.find((p) => p.pid === m.partnerA)!;
      const father = a.gender === "F" ? m.partnerB : m.partnerA;
      const mother = father === m.partnerA ? m.partnerB : m.partnerA;
      family = { father, mother, children: [] };
      families.set(key(father, mother), family);
    }
    family.marriage = m;
  }
  const fams = [...families.values()];
  const familyRefs = new Map<string, string[]>();
  for (const [i, f] of fams.entries()) {
    for (const [tag, pids] of [
      ["FAMS", [f.father, f.mother]],
      ["FAMC", f.children],
    ] as const)
      for (const pid of pids)
        if (pid) {
          if (!familyRefs.has(pid)) familyRefs.set(pid, []);
          familyRefs.get(pid)!.push(`1 ${tag} @F${i + 1}@`);
        }
  }
  for (const p of people) {
    lines.push(`0 @${ids.get(p.pid)}@ INDI`);
    appendText(lines, 1, "NAME", p.name);
    if (p.gender !== "U") lines.push(`1 SEX ${p.gender}`);
    if (p.dob) {
      lines.push("1 BIRT");
      appendText(lines, 2, "DATE", gedcomDate(p.dob));
    }
    if (p.alive === false) lines.push("1 DEAT Y");
    if (p.place) {
      lines.push("1 RESI");
      appendText(lines, 2, "PLAC", p.place);
    }
    if (p.comment) appendText(lines, 1, "NOTE", p.comment);
    // Standards-compatible custom data preserves fields genealogy programs may ignore.
    appendText(lines, 1, "_FT_PERSON", JSON.stringify(p));
    lines.push(...(familyRefs.get(p.pid) ?? []));
  }
  for (const [i, f] of fams.entries()) {
    lines.push(`0 @F${i + 1}@ FAM`);
    if (f.father) lines.push(`1 HUSB @${ids.get(f.father)}@`);
    if (f.mother) lines.push(`1 WIFE @${ids.get(f.mother)}@`);
    for (const pid of f.children) lines.push(`1 CHIL @${ids.get(pid)}@`);
    const m = f.marriage;
    if (m) {
      lines.push("1 MARR");
      if (m.date) appendText(lines, 2, "DATE", gedcomDate(m.date));
      if (m.place) appendText(lines, 2, "PLAC", m.place);
      if (m.status === "divorced") lines.push("1 DIV Y");
      appendText(
        lines,
        1,
        "_FT_MARRIAGE",
        JSON.stringify({ isPrimary: m.isPrimary, status: m.status }),
      );
    } else lines.push("1 _FT_MARRIAGE false");
  }
  return lines.concat("0 TRLR", "").join("\r\n");
}
