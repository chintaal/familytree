import {
  BaseEdge,
  getBezierPath,
  getSmoothStepPath,
  getStraightPath,
  Position,
  useStore,
  type EdgeProps,
  type InternalNode,
} from "@xyflow/react";
import type { MarriageChildLink } from "./marriageChildren.ts";

function handlePoint(
  node: InternalNode | undefined,
  type: "source" | "target",
  id: string | null | undefined,
) {
  const handle = node?.internals.handleBounds?.[type]?.find((h) => h.id === id);
  if (!node || !handle) return null;
  const origin = node.internals.positionAbsolute;
  const x = origin.x + handle.x + handle.width / 2;
  const y = origin.y + handle.y + handle.height / 2;
  // React Flow anchors paths to the outside edge of each measured handle.
  switch (handle.position) {
    case Position.Left:
      return { x: x - handle.width / 2, y };
    case Position.Right:
      return { x: x + handle.width / 2, y };
    case Position.Top:
      return { x, y: y - handle.height / 2 };
    case Position.Bottom:
      return { x, y: y + handle.height / 2 };
  }
}

export function MarriageChildEdge({
  id,
  data,
  style,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
}: EdgeProps<MarriageChildLink>) {
  // Both partners can be dragged, even the partner React Flow doesn't use as
  // an endpoint of this connector. Follow the measured marriage line live.
  const midpoint = useStore(
    ({ nodeLookup }) => {
      if (!data) return null;
      const { source, target, sourceHandle, targetHandle } = data.marriage;
      const a = handlePoint(nodeLookup.get(source), "source", sourceHandle);
      const b = handlePoint(nodeLookup.get(target), "target", targetHandle);
      return a && b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : null;
    },
    (a, b) => a?.x === b?.x && a?.y === b?.y,
  );
  if (!data || !midpoint) return null;

  const coordinates = {
    sourceX: data.reverse ? sourceX : midpoint.x,
    sourceY: data.reverse ? sourceY : midpoint.y,
    targetX: data.reverse ? midpoint.x : targetX,
    targetY: data.reverse ? midpoint.y : targetY,
    sourcePosition,
    targetPosition,
  };
  const route =
    data.connectorStyle === "straight"
      ? getStraightPath
      : data.connectorStyle === "curved"
        ? getBezierPath
        : getSmoothStepPath;
  const [path] = route(coordinates);
  return <BaseEdge id={id} path={path} style={style} />;
}
