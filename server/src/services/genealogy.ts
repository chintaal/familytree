import type {
  Person,
  PersonView,
  TreeNode,
  AncestorNode,
  Stats,
  QualityReport,
  RelationshipResult,
  CousinEntry,
  GraphData,
} from "@ft/shared";
import { allPersons, getPerson, childrenOf, allMarriages } from "../db/db.ts";

export interface Index {
  byPid: Map<string, Person>;
  kids: Map<string, string[]>; // parent pid -> child pids (ordered)
  spouses: Map<string, Set<string>>; // pid -> spouse pids (spouse_pid field + marriage table, merged)
}

function buildIndex(): Index {
  const people = allPersons();
  const byPid = new Map<string, Person>();
  const kids = new Map<string, string[]>();
  const spouses = new Map<string, Set<string>>();
  const addSpouse = (a: string, b: string) => {
    if (!spouses.has(a)) spouses.set(a, new Set());
    if (!spouses.has(b)) spouses.set(b, new Set());
    spouses.get(a)!.add(b);
    spouses.get(b)!.add(a);
  };
  for (const p of people) byPid.set(p.pid, p);
  for (const p of people) {
    for (const parent of new Set([p.fatherPid, p.motherPid])) {
      if (parent && byPid.has(parent)) {
        if (!kids.has(parent)) kids.set(parent, []);
        kids.get(parent)!.push(p.pid);
      }
    }
    if (p.spousePid && byPid.has(p.spousePid)) addSpouse(p.pid, p.spousePid);
  }
  for (const m of allMarriages()) {
    if (byPid.has(m.partnerA) && byPid.has(m.partnerB)) addSpouse(m.partnerA, m.partnerB);
  }
  // order siblings
  const order = (a: string, b: string) => {
    const pa = byPid.get(a)!;
    const pb = byPid.get(b)!;
    return (
      (pa.siblingNumber ?? 1e9) - (pb.siblingNumber ?? 1e9) ||
      (pa.sortOrder ?? 1e9) - (pb.sortOrder ?? 1e9) ||
      a.localeCompare(b)
    );
  };
  for (const list of kids.values()) list.sort(order);
  return { byPid, kids, spouses };
}

let cachedIndex: Index | null = null;
let cachedGenerations: Map<string, number> | null = null;
let dataVersion = 0;

/** Memoized index; rebuilt lazily after invalidateIndex() is called. */
export function getIndex(): Index {
  if (!cachedIndex) cachedIndex = buildIndex();
  return cachedIndex;
}

/** Call after any write to the person/marriage tables (create/update/delete/import). */
export function invalidateIndex(): void {
  cachedIndex = null;
  cachedGenerations = null;
  dataVersion++;
}

export function getDataVersion(): number {
  return dataVersion;
}

/**
 * Distance-from-roots generation number for every person, computed once per index build.
 * Iterative (explicit stack) rather than recursive: the forest has 1,000+ independent
 * roots and some chains are deep enough that recursion risks a stack overflow.
 */
export function computeGenerations(idx: Index): Map<string, number> {
  const gen = new Map<string, number>();
  const state = new Map<string, 1 | 2>(); // 1 = in progress (on stack), 2 = done
  for (const start of idx.byPid.keys()) {
    if (state.get(start) === 2) continue;
    const stack: string[] = [start];
    while (stack.length) {
      const cur = stack[stack.length - 1];
      if (state.get(cur) === 2) {
        stack.pop();
        continue;
      }
      if (state.get(cur) === 1) {
        // all parents already pushed (or skipped as cycles) — resolve now
        const p = idx.byPid.get(cur)!;
        let g = 0;
        for (const parent of [p.fatherPid, p.motherPid]) {
          if (parent && idx.byPid.has(parent)) {
            const pg = gen.get(parent);
            if (pg !== undefined) g = Math.max(g, pg + 1);
          }
        }
        gen.set(cur, g);
        state.set(cur, 2);
        stack.pop();
        continue;
      }
      state.set(cur, 1);
      const p = idx.byPid.get(cur)!;
      for (const parent of [p.fatherPid, p.motherPid]) {
        if (parent && idx.byPid.has(parent) && !state.has(parent)) stack.push(parent);
      }
    }
  }
  return gen;
}

export function getGenerations(): Map<string, number> {
  if (!cachedGenerations) cachedGenerations = computeGenerations(getIndex());
  return cachedGenerations;
}

// ---------------- person view ----------------

export function personView(pid: string): Omit<PersonView, "generation" | "clusterId"> | null {
  const p = getPerson(pid);
  if (!p) return null;
  const children = childrenOf(pid);
  return {
    ...p,
    fatherName: p.fatherPid ? (getPerson(p.fatherPid)?.name ?? null) : null,
    motherName: p.motherPid ? (getPerson(p.motherPid)?.name ?? null) : null,
    spouseName: p.spousePid ? (getPerson(p.spousePid)?.name ?? null) : null,
    childrenPids: children.map((c) => c.pid),
    kidsCount: children.length,
  };
}

export function relativesOf(pid: string) {
  const p = getPerson(pid);
  if (!p) return null;
  return {
    self: p,
    father: p.fatherPid ? getPerson(p.fatherPid) : null,
    mother: p.motherPid ? getPerson(p.motherPid) : null,
    spouses: [...(getIndex().spouses.get(pid) ?? [])]
      .map((x) => getPerson(x))
      .filter((x): x is Person => !!x),
    children: childrenOf(pid),
    siblings: siblingsOf(p),
  };
}

function siblingsOf(p: Person): Person[] {
  if (!p.fatherPid && !p.motherPid) return [];
  return allPersons().filter(
    (o) =>
      o.pid !== p.pid &&
      ((p.fatherPid && o.fatherPid === p.fatherPid) ||
        (p.motherPid && o.motherPid === p.motherPid)),
  );
}

// ---------------- descendant tree (twin of TopDown sheets) ----------------

export function descendantTree(pid: string, maxDepth = 6): TreeNode | null {
  const idx = getIndex();
  if (!idx.byPid.has(pid)) return null;
  const visited = new Set<string>();

  function build(curr: string, depth: number): TreeNode {
    visited.add(curr);
    const p = idx.byPid.get(curr)!;
    const sp = p.spousePid ? idx.byPid.get(p.spousePid) : null;
    const node: TreeNode = {
      pid: p.pid,
      name: p.name,
      gender: p.gender,
      alive: p.alive,
      dob: p.dob,
      spouse: sp ? { pid: sp.pid, name: sp.name, gender: sp.gender } : null,
      depth,
      children: [],
    };
    if (depth < maxDepth) {
      for (const childPid of idx.kids.get(curr) ?? []) {
        if (!visited.has(childPid)) node.children.push(build(childPid, depth + 1));
      }
    }
    return node;
  }
  return build(pid, 0);
}

// ---------------- ancestor tree (twin of Ancestors sheet) ----------------

export function ancestorTree(pid: string, maxGen = 6): AncestorNode | null {
  const p = getPerson(pid);
  if (!p) return null;

  function build(person: Person, generation: number, path: Set<string>): AncestorNode {
    const seen = new Set(path);
    seen.add(person.pid);
    const node: AncestorNode = {
      pid: person.pid,
      name: person.name,
      gender: person.gender,
      dob: person.dob,
      alive: person.alive,
      generation,
      father: null,
      mother: null,
    };
    if (generation < maxGen) {
      if (person.fatherPid && !seen.has(person.fatherPid)) {
        const f = getPerson(person.fatherPid);
        if (f) node.father = build(f, generation + 1, seen);
      }
      if (person.motherPid && !seen.has(person.motherPid)) {
        const m = getPerson(person.motherPid);
        if (m) node.mother = build(m, generation + 1, seen);
      }
    }
    return node;
  }
  return build(p, 0, new Set());
}

// ---------------- ancestor distance map (for kinship + cousins) ----------------

export function ancestorDistances(pid: string, idx: Index): Map<string, number> {
  const dist = new Map<string, number>();
  const queue: Array<[string, number]> = [[pid, 0]];
  while (queue.length) {
    const [curr, d] = queue.shift()!;
    if (dist.has(curr) && dist.get(curr)! <= d) continue;
    dist.set(curr, d);
    const p = idx.byPid.get(curr);
    if (!p) continue;
    for (const parent of [p.fatherPid, p.motherPid]) {
      if (parent && idx.byPid.has(parent)) queue.push([parent, d + 1]);
    }
  }
  return dist;
}

// ---------------- cousins (twin of Cousins sheet) ----------------

export function cousinsOf(pid: string): CousinEntry[] {
  const idx = getIndex();
  if (!idx.byPid.has(pid)) return [];
  const mine = ancestorDistances(pid, idx);
  const directLine = new Set(mine.keys()); // exclude my own ancestors/self
  const results: CousinEntry[] = [];

  for (const other of idx.byPid.keys()) {
    if (other === pid || directLine.has(other)) continue;
    const theirs = ancestorDistances(other, idx);
    // closest common ancestor
    let best: { m: number; n: number } | null = null;
    for (const [anc, m] of mine) {
      const n = theirs.get(anc);
      if (n === undefined) continue;
      if (!best || m + n < best.m + best.n) best = { m, n };
    }
    if (!best) continue;
    const { m, n } = best;
    if (m < 2 || n < 2) continue; // siblings/aunts handled elsewhere; cousins need m,n>=2
    const degree = Math.min(m, n) - 1;
    const removed = Math.abs(m - n);
    results.push({
      pid: other,
      name: idx.byPid.get(other)!.name,
      degree,
      removed,
      label: cousinLabel(degree, removed),
    });
  }
  results.sort(
    (a, b) => a.degree - b.degree || a.removed - b.removed || a.name.localeCompare(b.name),
  );
  return results;
}

// ---------------- relationship between two people ----------------

export function relationship(aPid: string, bPid: string): RelationshipResult {
  const idx = getIndex();
  const a = idx.byPid.get(aPid);
  const b = idx.byPid.get(bPid);
  const base: RelationshipResult = {
    from: aPid,
    to: bPid,
    found: false,
    label: "no known relationship",
    path: [],
  };
  if (!a || !b) return base;
  if (aPid === bPid)
    return {
      ...base,
      found: true,
      label: "same person",
      path: [{ pid: aPid, name: a.name, via: "self" }],
    };

  // BFS for a connecting path (blood + spouse), for visualization
  const path = bfsPath(aPid, bPid, idx);
  const aAnc = ancestorDistances(aPid, idx);
  const bAnc = ancestorDistances(bPid, idx);
  let best: { anc: string; m: number; n: number } | null = null;
  for (const [anc, m] of aAnc) {
    const n = bAnc.get(anc);
    if (n === undefined) continue;
    if (!best || m + n < best.m + best.n) best = { anc, m, n };
  }

  let label = "related";
  if (best) {
    label = kinshipLabel(best.m, best.n, b.gender);
  } else if (idx.spouses.get(aPid)?.has(bPid)) {
    label = b.gender === "F" ? "wife" : b.gender === "M" ? "husband" : "spouse";
  } else if (path.length) {
    label = "related by marriage";
  }

  return { from: aPid, to: bPid, found: path.length > 0 || !!best, label, path };
}

function bfsPath(a: string, b: string, idx: Index): RelationshipResult["path"] {
  const prev = new Map<string, { from: string; via: string }>();
  const q = [a];
  const seen = new Set([a]);
  while (q.length) {
    const cur = q.shift()!;
    if (cur === b) break;
    const p = idx.byPid.get(cur);
    if (!p) continue;
    const neighbors: Array<[string, string]> = [];
    if (p.fatherPid) neighbors.push([p.fatherPid, "father"]);
    if (p.motherPid) neighbors.push([p.motherPid, "mother"]);
    for (const sp of idx.spouses.get(cur) ?? []) neighbors.push([sp, "spouse"]);
    for (const childPid of idx.kids.get(cur) ?? []) neighbors.push([childPid, "child"]);
    for (const [nb, via] of neighbors) {
      if (!idx.byPid.has(nb) || seen.has(nb)) continue;
      seen.add(nb);
      prev.set(nb, { from: cur, via });
      q.push(nb);
    }
  }
  if (!prev.has(b) && a !== b) return [];
  const chain: RelationshipResult["path"] = [];
  let cur: string | undefined = b;
  while (cur && cur !== a) {
    const step = prev.get(cur);
    if (!step) break;
    chain.unshift({ pid: cur, name: idx.byPid.get(cur)!.name, via: step.via });
    cur = step.from;
  }
  chain.unshift({ pid: a, name: idx.byPid.get(a)!.name, via: "start" });
  return chain;
}

// ---------------- kinship labels ----------------

const ORD = [
  "zeroth",
  "first",
  "second",
  "third",
  "fourth",
  "fifth",
  "sixth",
  "seventh",
  "eighth",
  "ninth",
  "tenth",
];
function ordinal(n: number): string {
  return ORD[n] ?? `${n}th`;
}
export function greats(n: number): string {
  // n=0 -> "", 1 -> "great-", 2 -> "great-great-" ... compress beyond 2
  if (n <= 0) return "";
  if (n <= 2) return "great-".repeat(n);
  return `${n}x-great-`;
}

function cousinLabel(degree: number, removed: number): string {
  const base = `${ordinal(degree)} cousin`;
  if (removed === 0) return `${base}s`;
  if (removed === 1) return `${base} once removed`;
  if (removed === 2) return `${base} twice removed`;
  return `${base} ${removed}x removed`;
}

/** m = distance from A to common ancestor, n = distance from B. gender = B's gender. */
function kinshipLabel(m: number, n: number, gender: string): string {
  const male = gender === "M";
  const female = gender === "F";
  // B relative to A
  if (m === 0 && n === 0) return "same person";
  if (m === 0) {
    // B is a descendant of A
    if (n === 1) return male ? "son" : female ? "daughter" : "child";
    if (n === 2) return male ? "grandson" : female ? "granddaughter" : "grandchild";
    return `${greats(n - 2)}grand${male ? "son" : female ? "daughter" : "child"}`;
  }
  if (n === 0) {
    // B is an ancestor of A
    if (m === 1) return male ? "father" : female ? "mother" : "parent";
    if (m === 2) return male ? "grandfather" : female ? "grandmother" : "grandparent";
    return `${greats(m - 2)}grand${male ? "father" : female ? "mother" : "parent"}`;
  }
  if (m === 1 && n === 1) return male ? "brother" : female ? "sister" : "sibling";
  if (m === 1) {
    // A is sibling of B's ancestor -> B is A's niece/nephew line
    if (n === 2) return male ? "nephew" : female ? "niece" : "nibling";
    return `${greats(n - 2)}grand${male ? "nephew" : female ? "niece" : "nibling"}`;
  }
  if (n === 1) {
    // B is sibling of A's ancestor -> B is A's aunt/uncle line
    if (m === 2) return male ? "uncle" : female ? "aunt" : "auncle";
    return `${greats(m - 2)}grand${male ? "uncle" : female ? "aunt" : "auncle"}`;
  }
  return cousinLabel(Math.min(m, n) - 1, Math.abs(m - n));
}

// ---------------- statistics (twin of Statistics sheet) ----------------

export function statistics(): Stats {
  const idx = getIndex();
  const people = [...idx.byPid.values()];
  const bySideMap = new Map<string, number>();
  let male = 0,
    female = 0,
    unknown = 0,
    alive = 0,
    deceased = 0,
    roots = 0;
  for (const p of people) {
    if (p.gender === "M") male++;
    else if (p.gender === "F") female++;
    else unknown++;
    if (p.alive === true) alive++;
    else if (p.alive === false) deceased++;
    if (!p.fatherPid && !p.motherPid) roots++;
    const side = p.whoseSide ?? "(none)";
    bySideMap.set(side, (bySideMap.get(side) ?? 0) + 1);
  }

  // generation depth from roots (max descendant depth across forest); shared, cached
  const genMap = getGenerations();
  const genCount = new Map<number, number>();
  let maxGen = 0;
  for (const p of people) {
    const g = genMap.get(p.pid) ?? 0;
    maxGen = Math.max(maxGen, g);
    genCount.set(g, (genCount.get(g) ?? 0) + 1);
  }

  return {
    total: people.length,
    male,
    female,
    unknown,
    alive,
    deceased,
    roots,
    maxGenerationDepth: maxGen,
    bySide: [...bySideMap.entries()]
      .map(([side, count]) => ({ side, count }))
      .sort((a, b) => b.count - a.count),
    byGeneration: [...genCount.entries()]
      .map(([generation, count]) => ({ generation, count }))
      .sort((a, b) => a.generation - b.generation),
  };
}

// ---------------- data quality dashboard ----------------

export function qualityReport(): QualityReport {
  const idx = getIndex();
  const people = [...idx.byPid.values()];
  const missingGender: string[] = [];
  const missingDob: string[] = [];
  const missingPlace: string[] = [];
  const orphanParentRefs: { pid: string; missing: string }[] = [];
  const isolatedPeople: string[] = [];
  const nameMap = new Map<string, string[]>();

  for (const p of people) {
    if (p.gender === "U") missingGender.push(p.pid);
    if (!p.dob) missingDob.push(p.pid);
    if (!p.place) missingPlace.push(p.pid);
    if (p.fatherPid && !idx.byPid.has(p.fatherPid))
      orphanParentRefs.push({ pid: p.pid, missing: p.fatherPid });
    if (p.motherPid && !idx.byPid.has(p.motherPid))
      orphanParentRefs.push({ pid: p.pid, missing: p.motherPid });
    const hasKids = (idx.kids.get(p.pid) ?? []).length > 0;
    if (!p.fatherPid && !p.motherPid && !idx.spouses.get(p.pid)?.size && !hasKids)
      isolatedPeople.push(p.pid);
    const key = p.name.trim().toLowerCase();
    if (key) {
      if (!nameMap.has(key)) nameMap.set(key, []);
      nameMap.get(key)!.push(p.pid);
    }
  }

  // cycle detection (a person who is their own ancestor)
  const cycles: string[][] = [];
  const color = new Map<string, number>();
  for (const person of people) {
    if (color.has(person.pid)) continue;
    const path: string[] = [];
    const positions = new Map<string, number>();
    const stack: { pid: string; exit: boolean }[] = [{ pid: person.pid, exit: false }];
    while (stack.length) {
      const { pid, exit } = stack.pop()!;
      if (exit) {
        color.set(pid, 2);
        positions.delete(pid);
        path.pop();
        continue;
      }
      if (color.get(pid) === 2) continue;
      if (color.get(pid) === 1) {
        cycles.push([...path.slice(positions.get(pid) ?? 0), pid]);
        continue;
      }
      color.set(pid, 1);
      positions.set(pid, path.length);
      path.push(pid);
      stack.push({ pid, exit: true });
      const p = idx.byPid.get(pid)!;
      for (const parent of new Set([p.motherPid, p.fatherPid]))
        if (parent && idx.byPid.has(parent)) stack.push({ pid: parent, exit: false });
    }
  }

  const duplicateNames = [...nameMap.entries()]
    .filter(([, pids]) => pids.length > 1)
    .map(([name, pids]) => ({ name, pids }))
    .sort((a, b) => b.pids.length - a.pids.length);

  return {
    missingGender,
    missingDob,
    missingPlace,
    orphanParentRefs,
    cycles,
    duplicateNames,
    isolatedPeople,
  };
}

// ---------------- full relationship graph ----------------

export function graphData(side?: string): {
  nodes: Omit<GraphData["nodes"][number], "generation" | "clusterId">[];
  edges: GraphData["edges"];
} {
  const idx = getIndex();
  const nodes: Omit<GraphData["nodes"][number], "generation" | "clusterId">[] = [];
  const edges: GraphData["edges"] = [];
  const include = (p: Person) => !side || (p.whoseSide ?? "") === side;
  const present = new Set<string>();
  for (const p of idx.byPid.values()) {
    if (!include(p)) continue;
    present.add(p.pid);
    nodes.push({
      id: p.pid,
      label: p.name,
      gender: p.gender,
      side: p.whoseSide,
      alive: p.alive,
      dob: p.dob,
    });
  }
  const spouseSeen = new Set<string>();
  for (const p of idx.byPid.values()) {
    if (!present.has(p.pid)) continue;
    if (p.fatherPid && present.has(p.fatherPid))
      edges.push({
        id: `${p.fatherPid}->${p.pid}`,
        source: p.fatherPid,
        target: p.pid,
        kind: "parent",
      });
    // some source rows record the same pid as both parents (a data-entry quirk, not
    // a real second parent) — skip the mother edge rather than emit a duplicate id.
    if (p.motherPid && p.motherPid !== p.fatherPid && present.has(p.motherPid))
      edges.push({
        id: `${p.motherPid}->${p.pid}`,
        source: p.motherPid,
        target: p.pid,
        kind: "parent",
      });
    if (p.spousePid && present.has(p.spousePid)) {
      const key = [p.pid, p.spousePid].sort().join("~");
      if (!spouseSeen.has(key)) {
        spouseSeen.add(key);
        edges.push({ id: `sp:${key}`, source: p.pid, target: p.spousePid, kind: "spouse" });
      }
    }
  }
  for (const [pid, partners] of idx.spouses)
    for (const partner of partners) {
      const key = [pid, partner].sort().join("~");
      if (present.has(pid) && present.has(partner) && !spouseSeen.has(key)) {
        spouseSeen.add(key);
        edges.push({ id: `sp:${key}`, source: pid, target: partner, kind: "spouse" });
      }
    }
  return { nodes, edges };
}
