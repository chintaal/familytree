import * as XLSX from "xlsx";

interface ZipEntry {
  name: string;
  content: Uint8Array;
  type: number;
}
interface ZipFile {
  FullPaths: string[];
  FileIndex: ZipEntry[];
}
// SheetJS exposes its bundled ZIP reader, without TypeScript declarations.
const cfb = XLSX.CFB as {
  read(bytes: Uint8Array, options: { type: string }): ZipFile;
  write(
    zip: ZipFile,
    options: { type: string; fileType: string; compression: boolean },
  ): Uint8Array;
  find(zip: ZipFile, path: string): ZipEntry | null;
  utils: {
    cfb_add(zip: ZipFile, path: string, bytes: Uint8Array): void;
    cfb_del(zip: ZipFile, path: string): void;
  };
};

/** Bound expansion before a ZIP reader allocates decompressed workbook contents. */
export function checkWorkbookArchive(bytes: Uint8Array): void {
  const b = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (b.length < 22) throw new Error("Workbook is empty or damaged");
  if (b.readUInt16LE(0) !== 0x4b50) throw new Error("Choose a valid .xlsx or .xlsm workbook");
  let end = b.length - 22;
  const minimum = Math.max(0, end - 65535);
  while (end >= minimum && b.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < minimum) throw new Error("Workbook ZIP directory is missing or damaged");
  const count = b.readUInt16LE(end + 10);
  let pos = b.readUInt32LE(end + 16),
    total = 0;
  if (count > 10000) throw new Error("Workbook contains too many archive entries");
  for (let i = 0; i < count; i++) {
    if (pos + 46 > end || b.readUInt32LE(pos) !== 0x02014b50)
      throw new Error("Workbook ZIP directory is invalid");
    const size = b.readUInt32LE(pos + 24);
    total += size;
    if (size > 100 * 1024 * 1024 || total > 200 * 1024 * 1024)
      throw new Error("Workbook expands beyond the 200 MB limit");
    pos += 46 + b.readUInt16LE(pos + 28) + b.readUInt16LE(pos + 30) + b.readUInt16LE(pos + 32);
  }
}

export function openArchive(bytes: Uint8Array) {
  checkWorkbookArchive(bytes);
  const zip = cfb.read(Buffer.from(bytes), { type: "buffer" });
  return {
    text(path: string): string {
      const entry = cfb.find(zip, `/${path}`);
      if (!entry) throw new Error(`Workbook is missing ${path}`);
      return Buffer.from(entry.content).toString("utf8");
    },
    set(path: string, value: string) {
      cfb.utils.cfb_add(zip, `/${path}`, Buffer.from(value));
    },
    remove(path: string) {
      cfb.utils.cfb_del(zip, `/${path}`);
    },
    bytes() {
      return cfb.write(zip, { type: "buffer", fileType: "zip", compression: true });
    },
  };
}
