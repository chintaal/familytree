import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowUpRight,
  BookOpen,
  GitFork,
  Layers3,
  UsersRound,
  MapPin,
  Plus,
  FileUp,
  Network,
} from "lucide-react";
import { api } from "../lib/api.ts";
import { studioUrl, type StudioView } from "../lib/links.ts";
import { useShortcut } from "../lib/shortcuts.ts";
import { QueryError } from "../components/QueryState.tsx";
const treePlate = new URL("../assets/archive-tree.jpg", import.meta.url).href;

const chartChoices: { view: StudioView; title: string; description: string }[] = [
  {
    view: "tree",
    title: "Descendant tree",
    description: "Follow a family through its generations.",
  },
  {
    view: "pedigree",
    title: "Ancestor chart",
    description: "Trace parents and earlier generations.",
  },
  { view: "fan", title: "Ancestor fan", description: "Read a lineage in concentric rings." },
];

function ChartPreview({ view }: { view: StudioView }) {
  if (view === "fan") {
    return (
      <svg viewBox="0 0 240 96" aria-hidden="true" className="chart-specimen specimen-fan">
        {[0, 1, 2, 3].map((r) =>
          Array.from({ length: 2 ** r }, (_, i) => {
            const start = Math.PI + (i * Math.PI) / 2 ** r,
              end = start + Math.PI / 2 ** r;
            const point = (radius: number, angle: number) =>
              `${120 + radius * Math.cos(angle)},${86 + radius * Math.sin(angle)}`;
            const outer = 17 * (r + 1),
              inner = 17 * r;
            return (
              <path
                key={r + "-" + i}
                d={`M${point(inner, start)} L${point(outer, start)} A${outer},${outer} 0 0 1 ${point(outer, end)} L${point(inner, end)} ${inner ? `A${inner},${inner} 0 0 0 ${point(inner, start)}` : ""} Z`}
                fill={["#815432", "#a77748", "#b78d60", "#ccab86"][(i + r) % 4]}
              />
            );
          }),
        )}
      </svg>
    );
  }
  const rows =
    view === "tree"
      ? [
          [120, 20],
          [76, 47],
          [164, 47],
          [52, 75],
          [94, 75],
          [146, 75],
          [188, 75],
        ]
      : [
          [48, 49],
          [100, 31],
          [100, 67],
          [157, 18],
          [157, 41],
          [157, 58],
          [157, 81],
        ];
  return (
    <svg viewBox="0 0 240 96" aria-hidden="true" className={"chart-specimen specimen-" + view}>
      {rows.slice(1).map(([x, y], i) => {
        const [px, py] = rows[Math.floor(i / 2)];
        const path =
          view === "tree"
            ? `M${px},${py} V${(py + y) / 2} H${x} V${y}`
            : `M${px},${py} H${(px + x) / 2} V${y} H${x}`;
        return <path d={path} key={i} fill="none" stroke="currentColor" strokeWidth="1.25" />;
      })}
      {rows.map(([x, y], i) => (
        <g key={i}>
          <rect
            x={x - 11}
            y={y - 5}
            width="22"
            height="10"
            rx="3"
            fill={i ? "var(--specimen-paper)" : "currentColor"}
            stroke="currentColor"
            strokeWidth="1.25"
          />
          {i > 0 && <path d={`M${x - 5} ${y}h10`} stroke="currentColor" opacity=".65" />}
        </g>
      ))}
    </svg>
  );
}

export function ArchiveHome() {
  const navigate = useNavigate();
  const statsQuery = useQuery({ queryKey: ["stats"], queryFn: api.stats });
  const clustersQuery = useQuery({ queryKey: ["clusters"], queryFn: api.clusters });
  const { data: stats } = statsQuery;
  const clusters = clustersQuery.data;
  const populated = !!stats?.total;
  useShortcut("Studio", "1", "Graph view", () => navigate(studioUrl({ view: "graph" })), [
    navigate,
  ]);
  useShortcut("Studio", "2", "Tree view", () => navigate(studioUrl({ view: "tree" })), [navigate]);
  useShortcut("Studio", "3", "Pedigree view", () => navigate(studioUrl({ view: "pedigree" })), [
    navigate,
  ]);
  useShortcut("Studio", "4", "Grid view", () => navigate(studioUrl({ view: "grid" })), [navigate]);
  useShortcut("Studio", "5", "Fan chart", () => navigate(studioUrl({ view: "fan" })), [navigate]);
  useShortcut("Studio", "6", "Sunburst", () => navigate(studioUrl({ view: "sunburst" })), [
    navigate,
  ]);
  useShortcut("Studio", "7", "Family galaxy", () => navigate(studioUrl({ view: "clusters" })), [
    navigate,
  ]);
  const metrics = [
    { label: "People", value: stats?.total, icon: UsersRound, to: "/data" },
    {
      label: "Generations",
      value: stats && (stats.total ? stats.maxGenerationDepth + 1 : 0),
      icon: Layers3,
      to: "/dashboard",
    },
    {
      label: "Connected families",
      value: clusters?.length,
      icon: Network,
      to: studioUrl({ view: "clusters" }),
    },
    { label: "Living relatives", value: stats?.alive, icon: BookOpen, to: "/data?status=living" },
  ];
  return (
    <div className="archive-home">
      <section className="archive-cover">
        <div className="archive-cover-copy">
          <h1>Family archive</h1>
          <p>
            {populated
              ? "Explore your family’s branches, revisit a life story, or follow a connection across generations."
              : "Start with a name or bring in a family workbook. Your people, photographs and stories live here."}
          </p>
          <div className="cover-actions">
            <Link
              className="btn btn-primary"
              to={
                populated
                  ? studioUrl({ view: "tree", focus: clusters?.[0]?.rootPids[0] })
                  : "/?new=1"
              }
            >
              {populated ? <GitFork size={16} /> : <Plus size={16} />}{" "}
              {populated ? "Open tree studio" : "Add the first person"}
            </Link>
            <Link className="btn cover-secondary" to={populated ? "/data" : "/import-export"}>
              {populated ? <UsersRound size={16} /> : <FileUp size={16} />}{" "}
              {populated ? "Browse people" : "Preview an import"}
            </Link>
          </div>
        </div>
        <div className="cover-illustration">
          <img src={treePlate} width="960" height="640" alt="" fetchPriority="high" />
        </div>
      </section>
      {(statsQuery.isError || clustersQuery.isError) && (
        <QueryError
          error={statsQuery.error || clustersQuery.error}
          retry={() => {
            statsQuery.refetch();
            clustersQuery.refetch();
          }}
        />
      )}
      <div className="archive-metrics">
        {metrics.map(({ label, value, icon: MetricIcon, to }) => (
          <Link key={label} to={to} className="archive-metric">
            <MetricIcon size={19} strokeWidth={1.5} />
            <strong>{value?.toLocaleString() ?? "—"}</strong>
            <span>{label}</span>
          </Link>
        ))}
      </div>
      <section>
        <div className="home-section-heading">
          <h2>Explore the tree</h2>
          <Link to={studioUrl({ view: "graph" })}>
            All studio views <ArrowUpRight size={15} />
          </Link>
        </div>
        <div className="atlas-grid">
          {chartChoices.map((choice) => (
            <Link className="atlas-card" to={studioUrl({ view: choice.view })} key={choice.view}>
              <ChartPreview view={choice.view} />
              <div className="atlas-copy">
                <h3>
                  {choice.title} <ArrowUpRight size={16} />
                </h3>
                <p>{choice.description}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>
      <section className="home-lower">
        <div className="archive-panel">
          <h2>Family branches</h2>
          {clusters?.length ? (
            <ul className="branch-list">
              {clusters.slice(0, 5).map((c) => (
                <li key={c.id}>
                  <Link to={studioUrl({ view: "graph", cluster: c.id })}>
                    <GitFork size={17} />
                    <strong>{c.label}</strong>
                    <span>
                      {c.size} {c.size === 1 ? "person" : "people"}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">Branches appear as you connect people in the archive.</p>
          )}
        </div>
        <div className="archive-panel">
          <h2>Archive tools</h2>
          <ul className="branch-list">
            <li>
              <Link to="/path">
                <Network size={18} />
                <strong>Find a relationship</strong>
                <ArrowUpRight size={15} />
              </Link>
            </li>
            <li>
              <Link to="/heritage">
                <MapPin size={18} />
                <strong>Explore family places and events</strong>
                <ArrowUpRight size={15} />
              </Link>
            </li>
            <li>
              <Link to="/gallery">
                <BookOpen size={18} />
                <strong>Browse the photo collection</strong>
                <ArrowUpRight size={15} />
              </Link>
            </li>
          </ul>
        </div>
      </section>
    </div>
  );
}
