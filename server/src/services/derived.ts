import type { ClusterSummary } from "@ft/shared";
import { getIndex, getGenerations, type Index } from "./genealogy.ts";

/** Union-find over parent/child + spouse edges — the connected components are "families". */
class UnionFind {
  private parent = new Map<string, string>();

  private ensure(x: string): void {
    if (!this.parent.has(x)) this.parent.set(x, x);
  }

  find(x: string): string {
    this.ensure(x);
    let root = x;
    while (this.parent.get(root) !== root) root = this.parent.get(root)!;
    let cur = x;
    while (this.parent.get(cur) !== root) {
      const next = this.parent.get(cur)!;
      this.parent.set(cur, root);
      cur = next;
    }
    return root;
  }

  union(a: string, b: string): void {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.parent.set(ra, rb);
  }
}

interface Derived {
  generationOf: Map<string, number>;
  clusterOf: Map<string, number>;
  clusters: ClusterSummary[];
}

function computeClusters(
  idx: Index,
  generationOf: Map<string, number>,
): { clusterOf: Map<string, number>; clusters: ClusterSummary[] } {
  const uf = new UnionFind();
  for (const p of idx.byPid.values()) {
    if (p.fatherPid && idx.byPid.has(p.fatherPid)) uf.union(p.pid, p.fatherPid);
    if (p.motherPid && idx.byPid.has(p.motherPid)) uf.union(p.pid, p.motherPid);
  }
  for (const [pid, sps] of idx.spouses) {
    for (const sp of sps) uf.union(pid, sp);
  }

  const groups = new Map<string, string[]>();
  for (const pid of idx.byPid.keys()) {
    const root = uf.find(pid);
    if (!groups.has(root)) groups.set(root, []);
    groups.get(root)!.push(pid);
  }

  const raw = [...groups.values()].map((members) => {
    members.sort();
    const sideCounts = new Map<string, number>();
    const rootPids: string[] = [];
    let maxGeneration = 0;
    for (const pid of members) {
      const p = idx.byPid.get(pid)!;
      if (p.whoseSide) sideCounts.set(p.whoseSide, (sideCounts.get(p.whoseSide) ?? 0) + 1);
      if (!p.fatherPid && !p.motherPid) rootPids.push(pid);
      maxGeneration = Math.max(maxGeneration, generationOf.get(pid) ?? 0);
    }
    const sides = [...sideCounts.entries()].sort((a, b) => b[1] - a[1]).map(([s]) => s);
    const eldest = rootPids[0] ?? members[0];
    const label = sides[0] ?? idx.byPid.get(eldest)?.name ?? eldest;
    return {
      members,
      size: members.length,
      rootPids,
      sides,
      maxGeneration,
      label,
      minPid: members[0],
    };
  });

  raw.sort((a, b) => b.size - a.size || a.minPid.localeCompare(b.minPid));

  const clusterOf = new Map<string, number>();
  const clusters: ClusterSummary[] = raw.map((c, id) => {
    for (const pid of c.members) clusterOf.set(pid, id);
    return {
      id,
      size: c.size,
      label: c.label,
      sides: c.sides,
      rootPids: c.rootPids,
      maxGeneration: c.maxGeneration,
      colorIndex: id,
    };
  });

  return { clusterOf, clusters };
}

let cached: Derived | null = null;

/** Memoized clustering + generation lookup, rebuilt lazily after invalidateDerived(). */
export function getDerived(): Derived {
  if (cached) return cached;
  const idx = getIndex();
  const generationOf = getGenerations();
  const { clusterOf, clusters } = computeClusters(idx, generationOf);
  cached = { generationOf, clusterOf, clusters };
  return cached;
}

/** Call alongside invalidateIndex() after any write to person/marriage tables. */
export function invalidateDerived(): void {
  cached = null;
}
