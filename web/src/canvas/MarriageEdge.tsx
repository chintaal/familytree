import { memo, useState } from "react";
import { BaseEdge, EdgeLabelRenderer, getStraightPath, type EdgeProps } from "@xyflow/react";

function MarriageEdgeBase({ id, sourceX, sourceY, targetX, targetY, data }: EdgeProps) {
  const [hovered, setHovered] = useState(false);
  const verticalStack = Math.abs(targetY - sourceY) > Math.abs(targetX - sourceX) * 0.6;
  const midX = (sourceX + targetX) / 2;
  const midY = (sourceY + targetY) / 2;

  let path: string;
  if (verticalStack) {
    // Pedigree: parents stacked vertically — horizontal marriage bar between them.
    const barX = Math.min(sourceX, targetX) - 14;
    path = `M${sourceX},${sourceY} L${barX},${sourceY} L${barX},${targetY} L${targetX},${targetY}`;
  } else {
    [path] = getStraightPath({ sourceX, sourceY, targetX, targetY });
  }

  const labelX = verticalStack ? Math.min(sourceX, targetX) - 14 : midX;
  const labelY = verticalStack ? midY : midY - 10;
  const isPrimary = (data as { isPrimary?: boolean } | undefined)?.isPrimary !== false;

  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        style={{
          stroke: "var(--color-accent)",
          strokeWidth: hovered ? 3 : 2.4,
          strokeLinecap: "round",
          strokeLinejoin: "round",
        }}
      />
      {/* wide invisible hit-area so the thin marriage line is easy to hover */}
      <path
        d={path}
        fill="none"
        stroke="transparent"
        strokeWidth={16}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      />
      <circle
        cx={labelX}
        cy={labelY}
        r={5}
        fill="var(--color-surface)"
        stroke="var(--color-accent)"
        strokeWidth={2}
        style={{ pointerEvents: "none" }}
      />
      <text
        x={labelX}
        y={labelY + 4}
        textAnchor="middle"
        fill="var(--color-accent)"
        fontSize={10}
        fontWeight={700}
        style={{ pointerEvents: "none", userSelect: "none" }}
      >
        ⚭
      </text>
      {hovered && (
        <EdgeLabelRenderer>
          <div
            className="panel"
            style={{
              position: "absolute",
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY - 26}px)`,
              padding: "4px 9px",
              fontSize: 11,
              fontWeight: 600,
              color: "var(--color-text)",
              pointerEvents: "none",
              whiteSpace: "nowrap",
              zIndex: 50,
            }}
          >
            {isPrimary ? "Married" : "Married (secondary)"}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

export const MarriageEdge = memo(MarriageEdgeBase);
