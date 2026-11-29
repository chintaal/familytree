import type { FlowModel } from "./model.ts";

/** Keep connected relatives together before filling any spare slots from other components. */
export function boundedNeighborhood(model: FlowModel, seeds: string[], limit: number): FlowModel {
  if (model.nodes.length <= limit) return model;
  const ids = new Set(model.nodes.map((n) => n.id));
  const adjacent = new Map<string, string[]>();
  for (const edge of model.edges) {
    for (const [from, to] of [
      [edge.source, edge.target],
      [edge.target, edge.source],
    ]) {
      const links = adjacent.get(from) ?? [];
      links.push(to);
      adjacent.set(from, links);
    }
  }
  const seen = new Set<string>(),
    queue: string[] = [];
  function add(id: string) {
    if (seen.size >= limit || seen.has(id) || !ids.has(id)) return;
    seen.add(id);
    queue.push(id);
  }
  for (const id of seeds) add(id);
  let cursor = 0;
  for (const node of model.nodes) {
    if (cursor === queue.length) add(node.id);
    while (cursor < queue.length && seen.size < limit) {
      for (const other of adjacent.get(queue[cursor++]) ?? []) add(other);
    }
    if (seen.size >= limit) break;
  }
  return {
    nodes: model.nodes.filter((n) => seen.has(n.id)),
    edges: model.edges.filter((e) => seen.has(e.source) && seen.has(e.target)),
  };
}
