import type { FNode, FlowModel } from "./model.ts";

export interface FamilyTreeOptions {
  ancestorDepth: number;
  descendantDepth: number;
  showCollateral: boolean;
  showSpouses: boolean;
  showSpouseBranches: boolean;
}

/** Build a chart around the focus and, optionally, each of their recorded partners. */
export function buildFamilyTree(
  graph: FlowModel,
  focus: string,
  options: FamilyTreeOptions,
): FlowModel {
  const people = new Map(graph.nodes.map((person) => [person.id, person]));
  if (!people.has(focus)) return { nodes: [], edges: [] };

  const parents = new Map<string, string[]>();
  const children = new Map<string, string[]>();
  const spouses = new Map<string, string[]>();
  function link(index: Map<string, string[]>, from: string, to: string) {
    const links = index.get(from) ?? [];
    links.push(to);
    index.set(from, links);
  }
  const edges = graph.edges.filter((edge) => edge.source !== edge.target);
  for (const { source, target, kind } of edges) {
    if (kind === "parent") {
      link(parents, target, source);
      link(children, source, target);
    } else if (options.showSpouses) {
      link(spouses, source, target);
      link(spouses, target, source);
    }
  }

  const roots = [focus, ...(options.showSpouseBranches ? (spouses.get(focus) ?? []) : [])];
  const ancestors = new Map(roots.map((id) => [id, 0]));
  const branches = new Map<string, string | null>(roots.map((id) => [id, null]));
  // Map iteration visits new entries in insertion order, so shared ancestors
  // are assigned their shortest distance from either side of the family.
  for (const [id, depth] of ancestors) {
    if (depth >= options.ancestorDepth) continue;
    for (const parent of parents.get(id) ?? []) {
      if (ancestors.has(parent)) continue;
      ancestors.set(parent, depth + 1);
      branches.set(parent, branches.get(id) ?? parent);
    }
  }

  const generations = new Map(Array.from(ancestors, ([id, depth]) => [id, -depth]));
  const remainingByPerson = new Map<string, number>();
  const queue: { id: string; gen: number; remaining: number; branch: string | null }[] = [];
  function descend(id: string, gen: number, remaining: number, branch: string | null) {
    if ((remainingByPerson.get(id) ?? -1) >= remaining) return;
    remainingByPerson.set(id, remaining);
    if (!generations.has(id)) {
      generations.set(id, gen);
      branches.set(id, branch);
    }
    queue.push({ id, gen, remaining, branch });
  }
  let cursor = 0;
  function walkDescendants() {
    while (cursor < queue.length) {
      const { id, gen, remaining, branch } = queue[cursor++];
      if (remaining === 0) continue;
      for (const child of children.get(id) ?? []) {
        const childBranch = ancestors.has(child) ? null : (branches.get(child) ?? branch ?? child);
        descend(child, gen + 1, remaining - 1, childBranch);
      }
    }
  }
  for (const id of roots) descend(id, 0, options.descendantDepth, null);
  walkDescendants();
  if (options.showCollateral) {
    // Descend from each ancestor back to the focus generation: parents
    // contribute siblings, grandparents contribute first cousins, and so on.
    for (const [id, depth] of ancestors) {
      if (depth > 0) descend(id, -depth, depth, null);
    }
    walkDescendants();
  }

  // Show the partners of everyone in the chart, without following successive
  // marriages into unrelated families. Clicking a partner gives them their own chart.
  for (const [id, gen] of [...generations]) {
    for (const partner of spouses.get(id) ?? []) {
      if (generations.has(partner)) continue;
      generations.set(partner, gen);
      branches.set(partner, branches.get(id) ?? null);
    }
  }

  const nodes: FNode[] = [];
  for (const [id, gen] of generations) {
    const person = people.get(id)!;
    const partnerNames = (spouses.get(id) ?? []).map((partner) => people.get(partner)!.name);
    nodes.push({
      ...person,
      gen,
      treeBranch: branches.get(id) ?? null,
      sub: id === focus ? "Tree focus" : partnerNames.length ? `⚭ ${partnerNames.join(", ")}` : id,
    });
  }
  return {
    nodes,
    edges: edges.filter(
      ({ source, target, kind }) =>
        generations.has(source) &&
        generations.has(target) &&
        (kind === "parent" || options.showSpouses),
    ),
  };
}
