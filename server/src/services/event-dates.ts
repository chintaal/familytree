import type { ChronologyEntry } from "@ft/shared";
import { parseDate } from "./dates.ts";

type Bounds = { from: string | null; to: string | null; precision: ChronologyEntry["precision"] };
function calendar(text: string): Bounds | null {
  const date = parseDate(text);
  if (!date) return null;
  if (date.day) return { from: text, to: text, precision: "day" };
  if (!date.month) return { from: text + "-01-01", to: text + "-12-31", precision: "year" };
  const leap = date.year % 4 === 0 && (date.year % 100 !== 0 || date.year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return { from: text + "-01", to: text + "-" + days[date.month - 1], precision: "month" };
}
export function eventDate(text: string): Bounds {
  const value = text.trim();
  if (!value) return { from: null, to: null, precision: "unknown" };
  const plain = calendar(value);
  if (plain) return plain;
  const modifier = /^(before|after|about|circa|approx\.?|abt|bef|aft)\s+(.+)$/i.exec(value);
  if (modifier) {
    const bounds = calendar(modifier[2]);
    if (bounds) {
      if (/^(before|bef)$/i.test(modifier[1]))
        return { from: null, to: bounds.from, precision: "before" };
      if (/^(after|aft)$/i.test(modifier[1]))
        return { from: bounds.to, to: null, precision: "after" };
      return { ...bounds, precision: "approximate" };
    }
  }
  const range =
    /^(?:(?:between|bet|from)\s+)?(\d{4}(?:-\d{2}){0,2})\s+(?:and|to|–|-)\s+(\d{4}(?:-\d{2}){0,2})$/i.exec(
      value,
    );
  if (range) {
    const left = calendar(range[1]),
      right = calendar(range[2]);
    if (left?.from && right?.to && left.from <= right.to)
      return { from: left.from, to: right.to, precision: "range" };
  }
  return { from: null, to: null, precision: "unparsed" };
}
