import { posix } from "node:path";
import { openArchive } from "./archive.ts";

export function decodeXml(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, entity: string) => {
    if (entity.startsWith("#")) {
      const n =
        entity[1].toLowerCase() === "x" ? parseInt(entity.slice(2), 16) : Number(entity.slice(1));
      return n <= 0x10ffff ? String.fromCodePoint(n) : "";
    }
    return { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" }[entity.toLowerCase()]!;
  });
}
export function attribute(xml: string, name: string): string | null {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`(?:^|\\s)${escaped}=(?:"([^"]*)"|'([^']*)')`).exec(xml);
  return match ? decodeXml(match[1] ?? match[2]) : null;
}
type Archive = ReturnType<typeof openArchive>;
export function dataSheetPath(archive: Archive, name: string): string {
  const sheet = [...archive.text("xl/workbook.xml").matchAll(/<sheet\b[^>]*\/?\s*>/g)].find(
    (m) => attribute(m[0], "name") === name,
  )?.[0];
  const rid = sheet && attribute(sheet, "r:id");
  const rel = [
    ...archive.text("xl/_rels/workbook.xml.rels").matchAll(/<Relationship\b[^>]*\/?\s*>/g),
  ].find((m) => attribute(m[0], "Id") === rid)?.[0];
  const target = rel && attribute(rel, "Target");
  if (!target) throw new Error(`Cannot locate the "${name}" worksheet`);
  return target.startsWith("/") ? target.slice(1) : posix.normalize(posix.join("xl", target));
}
function excelText(xml: string): string {
  // Decode escaped underscores in one pass; a literal '_x000A_' must remain literal.
  return decodeXml(xml).replace(/_x([0-9a-f]{4})_/gi, (_, code: string) =>
    String.fromCharCode(parseInt(code, 16)),
  );
}
function richText(xml: string): string {
  return [...xml.replace(/<rPh\b[^>]*>[\s\S]*?<\/rPh>/g, "").matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)]
    .map((m) => excelText(m[1]))
    .join("");
}
/** Read source strings once, avoiding reader normalization of CRLF and Excel escapes. */
export function workbookStrings(archive: Archive, path: string): Map<string, string> {
  const sheet = archive.text(path);
  let shared: string[] = [];
  if (/\bt=["']s["']/.test(sheet)) {
    const rel = [
      ...archive.text("xl/_rels/workbook.xml.rels").matchAll(/<Relationship\b[^>]*\/?\s*>/g),
    ].find((m) => attribute(m[0], "Type")?.endsWith("/sharedStrings"))?.[0];
    const target = rel && attribute(rel, "Target");
    if (!target) throw new Error("Workbook shared string table is missing");
    const sharedPath = target.startsWith("/")
      ? target.slice(1)
      : posix.normalize(posix.join("xl", target));
    shared = [...archive.text(sharedPath).matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g)].map(
      (m) => richText(m[1] ?? ""),
    );
  }
  const strings = new Map<string, string>();
  for (const m of sheet.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
    const address = attribute(m[1], "r"),
      type = attribute(m[1], "t");
    if (!address) continue;
    if (type === "inlineStr") strings.set(address, richText(m[2] ?? ""));
    else if (type === "s") {
      const index = Number(/<v\b[^>]*>([\s\S]*?)<\/v>/.exec(m[2] ?? "")?.[1]);
      if (!Number.isInteger(index) || shared[index] === undefined)
        throw new Error(`Invalid shared string in cell ${address}`);
      strings.set(address, shared[index]);
    } else if (type === "str")
      strings.set(address, excelText(/<v\b[^>]*>([\s\S]*?)<\/v>/.exec(m[2] ?? "")?.[1] ?? ""));
  }
  return strings;
}
