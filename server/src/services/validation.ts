import { z } from "zod";
import type { Person } from "@ft/shared";
import { parseDate } from "./dates.ts";
import { allPersons } from "../db/db.ts";

const text = z.string().trim().max(500).nullable().optional();
export const personInput = z.object({
  name: z.string().trim().min(1, "Name is required").max(300),
  gender: z.enum(["M", "F", "U"]).optional(),
  dob: z.string().trim().max(100).nullable().optional(),
  fatherPid: text,
  motherPid: text,
  spousePid: text,
  siblingNumber: z.number().int().min(1).max(1000).nullable().optional(),
  identity: z.boolean().nullable().optional(),
  alive: z.boolean().nullable().optional(),
  whoseSide: text,
  place: text,
  comment: z.string().max(20000).nullable().optional(),
});

/** Check only the edited person's ancestry; legacy issues elsewhere remain editable. */
export function validatePerson(person: Person, people = allPersons()): void {
  if (person.dob && /^\d{4}(-\d{2})?(-\d{2})?$/.test(person.dob) && !parseDate(person.dob))
    throw new Error("Birth date is not a valid calendar date");
  const byPid = new Map(people.map((p) => [p.pid, p]));
  byPid.set(person.pid, person);
  for (const pid of [person.fatherPid, person.motherPid, person.spousePid]) {
    if (pid === person.pid) throw new Error("A person cannot be their own parent or spouse");
    if (pid && !byPid.has(pid)) throw new Error(`Related person ${pid} does not exist`);
  }
  if (person.fatherPid && person.fatherPid === person.motherPid)
    throw new Error("Father and mother must be different people");
  const seen = new Set<string>();
  const pending = [person.fatherPid, person.motherPid].filter((p): p is string => !!p);
  while (pending.length) {
    const pid = pending.pop()!;
    if (pid === person.pid) throw new Error("This parent link would create an ancestry cycle");
    if (seen.has(pid)) continue;
    seen.add(pid);
    const p = byPid.get(pid);
    if (p?.fatherPid) pending.push(p.fatherPid);
    if (p?.motherPid) pending.push(p.motherPid);
  }
}
