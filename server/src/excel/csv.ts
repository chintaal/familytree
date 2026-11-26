/** UTF-8 RFC 4180, with comma, semicolon and tab-delimited headers. No type inference. */
export function parseCsv(bytes: Uint8Array): string[][] {
  const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes).replace(/^\uFEFF/, "");
  let first = "",
    quote = false;
  for (const char of text) {
    if (char === '"') quote = !quote;
    if (!quote && (char === "\r" || char === "\n")) break;
    first += char;
  }
  const separator = [",", ";", "\t"].sort(
    (a, b) => first.split(b).length - first.split(a).length,
  )[0];
  const rows: string[][] = [];
  let row: string[] = [],
    field = "",
    quoted = false,
    closed = false;
  const pushField = () => {
    row.push(field);
    field = "";
    closed = false;
    if (row.length > 300) throw new Error("CSV exceeds 300 columns");
  };
  const pushRow = () => {
    pushField();
    rows.push(row);
    row = [];
    if (rows.length > 50001) throw new Error("CSV exceeds 50,000 people");
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
          closed = true;
        }
      } else field += c;
    } else if (c === '"' && !field && !closed) quoted = true;
    else if (c === separator) pushField();
    else if (c === "\n" || c === "\r") {
      pushRow();
      if (c === "\r" && text[i + 1] === "\n") i++;
    } else if (closed || c === '"')
      throw new Error(`Invalid CSV quoting near record ${rows.length + 1}`);
    else field += c;
  }
  if (quoted) throw new Error("CSV has an unclosed quoted field");
  if (field || row.length || closed) pushRow();
  return rows;
}

export const CSV_MARKER = "FamilyTree CSV";
export const CSV_VERSION = "1";
export function protectCsv(value: unknown): string {
  const s = value === null || value === undefined ? "" : String(value);
  // The marker lets our importer reverse exactly this escaping, preserving user text.
  return /^[\s]*[=+@-]|^[\t\r\n]|^'/.test(s) ? `'${s}` : s;
}
export function encodeCsv(rows: unknown[][]): string {
  const escape = (value: unknown) => {
    const s = protectCsv(value);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "\uFEFF" + rows.map((row) => row.map(escape).join(",")).join("\r\n") + "\r\n";
}
