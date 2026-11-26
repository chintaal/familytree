/** Exact calendar dates and year/month partials; approximate GEDCOM text remains text. */
export function parseDate(
  value: string | null,
): { year: number; month?: number; day?: number } | null {
  if (!value) return null;
  const m = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(value.trim());
  if (!m) return null;
  const year = Number(m[1]),
    month = m[2] ? Number(m[2]) : undefined,
    day = m[3] ? Number(m[3]) : undefined;
  if (year < 1 || (month !== undefined && (month < 1 || month > 12))) return null;
  if (day !== undefined) {
    const date = new Date(`${m[1]}-${m[2]}-${m[3]}T12:00:00Z`);
    if (
      date.getUTCFullYear() !== year ||
      date.getUTCMonth() + 1 !== month ||
      date.getUTCDate() !== day
    )
      return null;
  }
  return { year, month, day };
}

export function normalizeGedcomDate(value: string): string {
  const months = [
    "JAN",
    "FEB",
    "MAR",
    "APR",
    "MAY",
    "JUN",
    "JUL",
    "AUG",
    "SEP",
    "OCT",
    "NOV",
    "DEC",
  ];
  const m = /^(?:(\d{1,2}) )?([A-Z]{3}) (\d{4})$/i.exec(value);
  if (!m) return value;
  const month = months.indexOf(m[2].toUpperCase()) + 1;
  if (!month) return value;
  const iso = `${m[3]}-${String(month).padStart(2, "0")}${m[1] ? `-${m[1].padStart(2, "0")}` : ""}`;
  return parseDate(iso) ? iso : value;
}
