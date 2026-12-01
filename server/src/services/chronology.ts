import type { ChronologyEntry } from "@ft/shared";
import { allPersons, allMarriages } from "../db/db.ts";
import { lifeEvents } from "../db/life-records.ts";
import { eventDate } from "./event-dates.ts";
export function chronology(): ChronologyEntry[] {
  const people = allPersons(),
    names = new Map(people.map((p) => [p.pid, p.name]));
  const entries = [
    ...people
      .filter((p) => p.dob)
      .map((p) => ({
        id: "birth." + p.pid,
        pid: p.pid,
        title: "Birth",
        date: p.dob!,
        endDate: "",
        place: p.place ?? "",
        preferred: false,
      })),
    ...allMarriages()
      .filter((m) => m.date)
      .map((m) => ({
        id: "marriage." + m.id,
        pid: m.partnerA,
        title: `Partnership with ${names.get(m.partnerB)}`,
        date: m.date!,
        endDate: "",
        place: m.place ?? "",
        preferred: false,
      })),
    ...lifeEvents().map((e) => ({
      id: e.id,
      pid: e.pid,
      title: e.title,
      date: e.date,
      endDate: e.endDate,
      place: e.place,
      preferred: e.preferred,
    })),
  ];
  return entries
    .map((entry) => {
      const bounds = eventDate(entry.date);
      return {
        ...entry,
        name: names.get(entry.pid)!,
        sortDate: bounds.from ?? bounds.to,
        precision: bounds.precision,
      };
    })
    .sort(
      (a, b) =>
        (a.sortDate ?? "99999").localeCompare(b.sortDate ?? "99999") || a.id.localeCompare(b.id),
    );
}
