import type {
  KinshipRollups,
  DescendantDepthEntry,
  CousinDegreeEntry,
  RollupGroup,
  SubtreeStats,
} from "@ft/shared";
import { getIndex, ancestorDistances, cousinsOf, greats, type Index } from "./genealogy.ts";
import { getDerived } from "./derived.ts";

function group(pids: string[]): RollupGroup {
  return { count: pids.length, pids };
}

function siblingsDetailed(pid: string, idx: Index): { full: string[]; half: string[] } {
  const p = idx.byPid.get(pid);
  const full: string[] = [];
  const half: string[] = [];
  if (!p || (!p.fatherPid && !p.motherPid)) return { full, half };
  for (const [otherPid, other] of idx.byPid) {
    if (otherPid === pid) continue;
    const sameFather = !!p.fatherPid && other.fatherPid === p.fatherPid;
    const sameMother = !!p.motherPid && other.motherPid === p.motherPid;
    if (sameFather && sameMother) full.push(otherPid);
    else if (sameFather || sameMother) half.push(otherPid);
  }
  return { full, half };
}

function spousesOf(pid: string, idx: Index): string[] {
  return [...(idx.spouses.get(pid) ?? [])];
}

function depthLabel(depth: number): string {
  if (depth === 1) return "children";
  if (depth === 2) return "grandchildren";
  return `${greats(depth - 2)}grandchildren`;
}

function descendantsByDepth(pid: string, idx: Index): DescendantDepthEntry[] {
  const byDepth = new Map<number, string[]>();
  const visited = new Set([pid]);
  let frontier = idx.kids.get(pid) ?? [];
  let depth = 1;
  while (frontier.length && depth <= 40) {
    const layer: string[] = [];
    const next: string[] = [];
    for (const p of frontier) {
      if (visited.has(p)) continue;
      visited.add(p);
      layer.push(p);
      for (const c of idx.kids.get(p) ?? []) next.push(c);
    }
    if (layer.length) byDepth.set(depth, layer);
    frontier = next;
    depth++;
  }
  return [...byDepth.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([d, pids]) => ({ depth: d, label: depthLabel(d), count: pids.length, pids }));
}

/** Every category of relative for one person, counted and listed. */
export function rollupsFor(pid: string): KinshipRollups | null {
  const idx = getIndex();
  const p = idx.byPid.get(pid);
  if (!p) return null;
  const derived = getDerived();

  const descByDepth = descendantsByDepth(pid, idx);
  const totalDescendants = descByDepth.reduce((s, e) => s + e.count, 0);

  const { full: siblings, half: halfSiblings } = siblingsDetailed(pid, idx);

  const niecesNephews = new Set<string>();
  for (const sib of [...siblings, ...halfSiblings]) {
    for (const child of idx.kids.get(sib) ?? []) niecesNephews.add(child);
  }

  const unclesAunts = new Set<string>();
  for (const parent of [p.fatherPid, p.motherPid]) {
    if (!parent || !idx.byPid.has(parent)) continue;
    const { full, half } = siblingsDetailed(parent, idx);
    for (const s of [...full, ...half]) unclesAunts.add(s);
  }

  const grandUnclesAunts = new Set<string>();
  const father = p.fatherPid ? idx.byPid.get(p.fatherPid) : null;
  const mother = p.motherPid ? idx.byPid.get(p.motherPid) : null;
  for (const gp of [father?.fatherPid, father?.motherPid, mother?.fatherPid, mother?.motherPid]) {
    if (!gp || !idx.byPid.has(gp)) continue;
    const { full, half } = siblingsDetailed(gp, idx);
    for (const s of [...full, ...half]) grandUnclesAunts.add(s);
  }

  const cousinList = cousinsOf(pid);
  const cousinGroups = new Map<string, CousinDegreeEntry>();
  for (const c of cousinList) {
    const key = `${c.degree}:${c.removed}`;
    if (!cousinGroups.has(key))
      cousinGroups.set(key, { degree: c.degree, removed: c.removed, count: 0, pids: [] });
    const g = cousinGroups.get(key)!;
    g.count++;
    g.pids.push(c.pid);
  }
  const cousinsByDegree = [...cousinGroups.values()].sort(
    (a, b) => a.degree - b.degree || a.removed - b.removed,
  );

  const spouses = spousesOf(pid, idx);

  const inLaws = new Set<string>();
  for (const sp of spouses) {
    const spPerson = idx.byPid.get(sp);
    if (!spPerson) continue;
    if (spPerson.fatherPid) inLaws.add(spPerson.fatherPid);
    if (spPerson.motherPid) inLaws.add(spPerson.motherPid);
    const { full, half } = siblingsDetailed(sp, idx);
    for (const s of [...full, ...half]) inLaws.add(s);
  }
  for (const child of idx.kids.get(pid) ?? []) {
    for (const sp of spousesOf(child, idx)) inLaws.add(sp);
  }
  for (const sib of [...siblings, ...halfSiblings]) {
    for (const sp of spousesOf(sib, idx)) inLaws.add(sp);
  }
  inLaws.delete(pid);

  const ancestors = [...ancestorDistances(pid, idx).keys()].filter((k) => k !== pid);
  const clusterId = derived.clusterOf.get(pid) ?? -1;

  return {
    pid,
    generation: derived.generationOf.get(pid) ?? 0,
    clusterId,
    clusterSize: derived.clusters[clusterId]?.size ?? 1,
    children: group(idx.kids.get(pid) ?? []),
    descendantsByDepth: descByDepth,
    totalDescendants,
    siblings: group(siblings),
    halfSiblings: group(halfSiblings),
    niecesNephews: group([...niecesNephews]),
    unclesAunts: group([...unclesAunts]),
    grandUnclesAunts: group([...grandUnclesAunts]),
    cousinsByDegree,
    totalCousins: cousinList.length,
    spouses: group(spouses),
    inLaws: group([...inLaws]),
    totalAncestors: ancestors.length,
  };
}

/** Aggregate stats for a person's descendant subtree (not just their own rollup counts). */
export function subtreeStats(pid: string): SubtreeStats | null {
  const idx = getIndex();
  if (!idx.byPid.has(pid)) return null;
  const descByDepth = descendantsByDepth(pid, idx);
  const allDescPids = descByDepth.flatMap((e) => e.pids);

  let male = 0,
    female = 0,
    unknown = 0,
    living = 0,
    deceased = 0;
  const sideSet = new Set<string>();
  for (const dPid of allDescPids) {
    const person = idx.byPid.get(dPid)!;
    if (person.gender === "M") male++;
    else if (person.gender === "F") female++;
    else unknown++;
    if (person.alive === true) living++;
    else if (person.alive === false) deceased++;
    if (person.whoseSide) sideSet.add(person.whoseSide);
  }

  return {
    pid,
    totalDescendants: allDescPids.length,
    byGeneration: descByDepth.map((e) => ({ generation: e.depth, count: e.count })),
    byGender: { male, female, unknown },
    livingCount: living,
    deceasedCount: deceased,
    sides: [...sideSet],
    maxDepth: descByDepth.length ? descByDepth[descByDepth.length - 1].depth : 0,
  };
}
