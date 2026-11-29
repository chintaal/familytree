import { memo, useState } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { formatDate, formatDeath } from "../lib/format.ts";
import { resolveTint } from "../lib/colors.ts";
import type { PersonNodeData } from "./layout.ts";

function PersonNodeBase({ data }: NodeProps) {
  const d = data as PersonNodeData;
  const [failedUrl, setFailedUrl] = useState<string>();
  const tint = resolveTint(d.colorBy ?? "gender", {
    gender: d.gender,
    alive: d.alive,
    side: d.side,
    generation: d.generation,
    clusterId: d.clusterId,
    maxGeneration: d.maxGeneration,
  });
  const deceased = d.alive === false;
  const w = d.nodeW ?? 252;
  const h = d.nodeH ?? 104;
  const roleClass = d.role ? ` rf-card--${d.role}` : "";

  return (
    <div
      className={`rf-card${roleClass}`}
      style={{
        width: w,
        height: h,
        ["--node-tint" as string]: tint,
      }}
    >
      <div className="rf-card__name" title={d.name}>
        {d.portraitUrl && failedUrl !== d.portraitUrl && (
          <img
            className="rf-card__portrait"
            src={d.portraitUrl}
            alt=""
            decoding="async"
            draggable={false}
            onError={() => setFailedUrl(d.portraitUrl)}
          />
        )}
        <span>{d.name}</span>
      </div>
      <div className="rf-card__meta">
        {d.showSubtitle && d.sub && <div className="rf-card__sub">{d.sub}</div>}
        {d.showDates && (
          <div className="rf-card__dates">
            <span className="rf-card__date rf-card__date--birth">
              <span className="rf-card__date-dot" />
              {formatDate(d.dob)}
            </span>
            <span
              className="rf-card__date rf-card__date--death"
              data-deceased={deceased || undefined}
            >
              <span className="rf-card__date-dot" />
              {formatDeath(d.alive)}
            </span>
          </div>
        )}
      </div>

      <div
        className="rf-card__status"
        aria-hidden
        data-living={d.alive === true ? "" : undefined}
        data-deceased={deceased ? "" : undefined}
        title={d.alive === true ? "Living" : deceased ? "Deceased" : undefined}
      />

      <Handle id="tt" type="target" position={Position.Top} />
      <Handle id="bs" type="source" position={Position.Bottom} />
      <Handle id="lt" type="target" position={Position.Left} />
      <Handle id="rs" type="source" position={Position.Right} />
    </div>
  );
}

export const PersonNode = memo(PersonNodeBase);
