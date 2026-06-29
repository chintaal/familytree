import { memo } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { genderColor, initials } from "../lib/format.ts";
import { NODE_W, NODE_H, type PersonNodeData } from "./layout.ts";

function aliveColor(alive: boolean | null): string {
  if (alive === true) return "var(--color-good)";
  if (alive === false) return "var(--color-faint)";
  return "transparent";
}

function PersonNodeBase({ data }: NodeProps) {
  const d = data as PersonNodeData;
  const color = genderColor(d.gender);

  return (
    <div
      className="rf-card"
      style={{
        width: NODE_W,
        height: NODE_H,
        display: "flex",
        alignItems: "center",
        gap: 10,
        padding: "0 12px 0 0",
        borderRadius: 13,
        background: "var(--color-surface)",
        border: "1px solid var(--color-border)",
        boxShadow: "var(--shadow-sm)",
        overflow: "hidden",
        transition: "box-shadow .15s, border-color .15s",
      }}
    >
      <span style={{ width: 4, height: "100%", background: color, flexShrink: 0 }} />
      <span
        style={{
          width: 38, height: 38, borderRadius: "50%", flexShrink: 0,
          background: color, color: "#0b0e13",
          display: "grid", placeItems: "center", fontSize: 13, fontWeight: 800,
        }}
      >
        {initials(d.name)}
      </span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 700, fontSize: 13.5, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
          {d.name}
        </div>
        <div style={{ fontSize: 11.5, color: "var(--color-muted)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
          {d.sub}
        </div>
      </span>
      {d.alive !== null && (
        <span
          title={d.alive ? "Living" : "Deceased"}
          style={{
            width: 9, height: 9, borderRadius: "50%", flexShrink: 0,
            background: d.alive ? aliveColor(d.alive) : "transparent",
            border: d.alive ? "none" : `1.5px solid ${aliveColor(d.alive)}`,
          }}
        />
      )}

      <Handle id="tt" type="target" position={Position.Top} />
      <Handle id="bs" type="source" position={Position.Bottom} />
      <Handle id="lt" type="target" position={Position.Left} />
      <Handle id="rs" type="source" position={Position.Right} />
    </div>
  );
}

export const PersonNode = memo(PersonNodeBase);
