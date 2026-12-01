import type { Person, PersonCustomField, MergePlan } from "@ft/shared";
import { allPersons, deletePerson, getPerson } from "../db/db.ts";
import { storeMergedPeople } from "../db/features.ts";
import { mergeCitationCandidates, saveCitation } from "../db/citations.ts";
import { validatePerson } from "./validation.ts";

import { personCustomFields, setFieldValue } from "../db/custom-fields.ts";
import { familyLinks, moveLifeRecords } from "../db/life-records.ts";
import { portraitConflict, mergePhotoReferences } from "../db/photos.ts";

const FIELDS = [
  "name",
  "gender",
  "dob",
  "fatherPid",
  "motherPid",
  "spousePid",
  "siblingNumber",
  "identity",
  "alive",
  "whoseSide",
  "place",
  "comment",
] as const;
export function mergePlan(
  targetPid: string,
  sourcePid: string,
  choices: Record<string, "target" | "source"> = {},
) {
  if (targetPid === sourcePid) throw new Error("Choose two different people");
  const target = getPerson(targetPid),
    source = getPerson(sourcePid);
  if (!target || !source) throw new Error("Both people must exist");
  const merged = { ...target };
  if (
    familyLinks(sourcePid).some(
      (link) => link.parentPid === targetPid || link.childPid === targetPid,
    )
  )
    throw new Error("Cannot merge people connected by a recorded parent or guardian link");
  const conflicts: MergePlan["conflicts"] = portraitConflict(sourcePid, targetPid);
  const empty = (v: unknown) => v === null || v === "" || v === "U";
  for (const key of FIELDS) {
    if (choices[key] === "source" || (empty(target[key]) && !empty(source[key])))
      (merged as unknown as Record<string, unknown>)[key] = source[key];
    if (!empty(target[key]) && !empty(source[key]) && target[key] !== source[key])
      conflicts.push({ field: key, target: target[key], source: source[key] });
  }
  const customValues: PersonCustomField[] = [];
  const targetValues = new Map(
    personCustomFields(targetPid).map((field) => [field.id, field.value]),
  );
  for (const field of personCustomFields(sourcePid)) {
    if (field.value === null) continue;
    const current = targetValues.get(field.id) ?? null;
    const key = "custom." + field.id;
    const display = (value: unknown) =>
      field.options.find((option) => option.id === value)?.label ?? value;
    if (current !== null && current !== field.value)
      conflicts.push({
        field: key,
        label: field.name,
        target: display(current),
        source: display(field.value),
      });
    if (current === null || choices[key] === "source") customValues.push(field);
  }
  const people = allPersons()
    .filter((p) => p.pid !== sourcePid)
    .map((p) => {
      const next = p.pid === targetPid ? { ...merged } : { ...p };
      for (const key of ["fatherPid", "motherPid", "spousePid"] as const) {
        if (next[key] === sourcePid) next[key] = targetPid;
        if (next[key] === next.pid) next[key] = null;
      }
      return next;
    });
  // Merging an ancestor into a descendant would silently lose ancestry.
  for (const start of [target, source]) {
    const sought = start.pid === targetPid ? sourcePid : targetPid;
    const byPid = new Map(allPersons().map((p) => [p.pid, p]));
    const queue = [start.fatherPid, start.motherPid];
    const seen = new Set<string>();
    while (queue.length) {
      const id = queue.pop();
      if (!id || seen.has(id)) continue;
      if (id === sought)
        throw new Error("Cannot merge people connected as ancestor and descendant");
      seen.add(id);
      const p = byPid.get(id);
      if (p) queue.push(p.fatherPid, p.motherPid);
    }
  }
  for (const p of people) {
    const old = getPerson(p.pid)!;
    if (p.pid === targetPid || p.fatherPid !== old.fatherPid || p.motherPid !== old.motherPid)
      validatePerson(p, people);
  }
  return {
    target,
    source,
    merged: people.find((p) => p.pid === targetPid)!,
    conflicts,
    customValues,
    people,
    references: allPersons().filter((p) =>
      [p.fatherPid, p.motherPid, p.spousePid].includes(sourcePid),
    ).length,
  };
}

export function mergePeople(
  targetPid: string,
  sourcePid: string,
  choices: Record<string, "target" | "source">,
): Person {
  const plan = mergePlan(targetPid, sourcePid, choices);
  const mergedByPid = new Map(plan.people.map((p) => [p.pid, p]));
  const retained = mergeCitationCandidates(sourcePid).flatMap((citation) => {
    const pid = citation.pid === sourcePid ? targetPid : citation.pid;
    const before = getPerson(citation.pid)?.[citation.claim];
    const parentClaim = citation.claim === "fatherPid" || citation.claim === "motherPid";
    const equivalent = parentClaim && before === sourcePid ? targetPid : before;
    return equivalent && mergedByPid.get(pid)?.[citation.claim] === equivalent
      ? [{ ...citation, pid }]
      : [];
  });
  for (const field of plan.customValues) setFieldValue(targetPid, field, field.value);
  moveLifeRecords(sourcePid, targetPid);
  mergePhotoReferences(sourcePid, targetPid, choices.portrait === "source");
  storeMergedPeople(plan.people, sourcePid, targetPid);
  deletePerson(sourcePid);
  for (const citation of retained) saveCitation(citation);
  return plan.merged;
}
