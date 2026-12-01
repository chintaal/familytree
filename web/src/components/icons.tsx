import {
  ArrowUpRight,
  CalendarDays,
  History,
  BadgeCheck,
  GitFork,
  Images,
  LayoutDashboard,
  LayoutGrid,
  LayoutPanelTop,
  Link2,
  Moon,
  Network,
  Package,
  Pencil,
  Plus,
  Search,
  Sprout,
  Sun,
  SunMoon,
  Trash2,
  TreeDeciduous,
  Users,
  X,
  type LucideIcon,
  type LucideProps,
} from "lucide-react";

export const Icons = {
  heritage: CalendarDays,
  history: History,
  gallery: Images,
  logo: TreeDeciduous,
  studio: LayoutPanelTop,
  graph: Network,
  tree: TreeDeciduous,
  pedigree: GitFork,
  grid: LayoutGrid,
  people: Users,
  relate: Link2,
  quality: BadgeCheck,
  importExport: Package,
  dashboard: LayoutDashboard,
  cousins: Users,
  search: Search,
  add: Plus,
  themeLight: Sun,
  themeDark: Moon,
  themeToggle: SunMoon,
  empty: Sprout,
  edit: Pencil,
  delete: Trash2,
  close: X,
  external: ArrowUpRight,
} as const satisfies Record<string, LucideIcon>;

export type AppIconName = keyof typeof Icons;

type IconProps = LucideProps & { name: AppIconName };

export function Icon({ name, size = 18, strokeWidth = 1.75, ...props }: IconProps) {
  const Cmp = Icons[name];
  return <Cmp size={size} strokeWidth={strokeWidth} aria-hidden {...props} />;
}

export function IconLabel({
  name,
  children,
  size = 16,
  gap = 7,
}: {
  name: AppIconName;
  children: React.ReactNode;
  size?: number;
  gap?: number;
}) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap }}>
      <Icon name={name} size={size} />
      {children}
    </span>
  );
}

export function PageHeading({ name, children }: { name: AppIconName; children: React.ReactNode }) {
  return (
    <h1 className="workspace-heading">
      <span className="workspace-heading-icon">
        <Icon name={name} size={23} strokeWidth={1.65} />
      </span>
      <span>{children}</span>
    </h1>
  );
}
