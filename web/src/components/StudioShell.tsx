import { useEffect, useRef, useState } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  TreeDeciduous,
  PanelsTopLeft,
  GitFork,
  UsersRound,
  Route,
  Images,
  Map,
  ChartNoAxesColumn,
  ListChecks,
  History,
  ArrowLeftRight,
  Search,
  Menu,
  Sun,
  Moon,
  Keyboard,
  SlidersHorizontal,
  Plus,
  X,
  ChevronRight,
  type LucideIcon,
} from "lucide-react";
import { useTheme } from "../lib/theme.ts";
import { personUrl, readStudioView, readTreePreset, studioUrl } from "../lib/links.ts";
import { CommandPalette } from "./CommandPalette.tsx";
import { ShortcutHelp } from "./ShortcutHelp.tsx";
import { PersonForm } from "./PersonForm.tsx";
import { Modal } from "./Modal.tsx";
import { ChartSettings } from "./ViewMenu.tsx";
import { useViewPrefsState, ViewPrefsContext } from "../lib/viewPrefs.ts";
import { installShortcutListener, useShortcut } from "../lib/shortcuts.ts";

interface Destination {
  label: string;
  to: string;
  icon: LucideIcon;
}
const browse: Destination[] = [
  { label: "Archive home", to: "/", icon: PanelsTopLeft },
  { label: "Tree studio", to: studioUrl({ view: "tree" }), icon: GitFork },
  { label: "People", to: "/data", icon: UsersRound },
  { label: "Relationships", to: "/path", icon: Route },
  { label: "Heritage", to: "/heritage", icon: Map },
  { label: "Photo gallery", to: "/gallery", icon: Images },
];
const manage: Destination[] = [
  { label: "Family overview", to: "/dashboard", icon: ChartNoAxesColumn },
  { label: "Data quality", to: "/quality", icon: ListChecks },
  { label: "History & backups", to: "/history", icon: History },
  { label: "Import & export", to: "/import-export", icon: ArrowLeftRight },
];

export function StudioShell() {
  const navigate = useNavigate();
  const location = useLocation();
  const { theme, toggle } = useTheme();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const mainRef = useRef<HTMLElement>(null);
  const viewPrefs = useViewPrefsState();
  const params = new URLSearchParams(location.search);
  const adding = params.get("new") === "1";
  params.delete("new");
  const chart = location.pathname === "/" && params.size > 0;
  const current = chart
    ? browse[1]
    : ([...browse, ...manage].find((d) => d.to === location.pathname) ??
      (location.pathname.startsWith("/person/")
        ? browse[2]
        : location.pathname.startsWith("/cousins/")
          ? browse[3]
          : manage[1]));
  const pagePath = location.pathname;
  useEffect(() => {
    mainRef.current?.scrollTo(0, 0);
  }, [pagePath, chart]);
  const cancelCreate = () => {
    if (location.state?.addPersonFrom) navigate(-1);
    else
      navigate(
        { pathname: location.pathname, search: params.toString(), hash: location.hash },
        { replace: true },
      );
  };
  const addPerson = () => {
    params.set("new", "1");
    navigate(
      { pathname: location.pathname, search: params.toString(), hash: location.hash },
      { state: { addPersonFrom: location.key } },
    );
  };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (
        (event.metaKey || event.ctrlKey) &&
        event.key.toLowerCase() === "k" &&
        !document.querySelector("dialog[open]")
      ) {
        event.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => installShortcutListener(), []);
  useShortcut("Global", "?", "Show this help", () => setHelpOpen(true), []);
  useShortcut("Global", "/", "Search people or run a command", () => setPaletteOpen(true), []);

  const navigation = (mobile: boolean) => (
    <>
      <Link
        className="archive-brand"
        to="/"
        onClick={() => setNavOpen(false)}
        aria-label="Go to archive home"
      >
        <span className="brand-mark">
          <TreeDeciduous aria-hidden />
        </span>
        <span>Family Tree</span>
      </Link>
      {mobile && (
        <button
          className="nav-close"
          onClick={() => setNavOpen(false)}
          aria-label="Close navigation"
        >
          <X />
        </button>
      )}
      <nav aria-label="Archive navigation">
        {[
          { items: browse, label: "Archive" },
          { items: manage, label: "Workspace" },
        ].map(({ items, label }) => (
          <div className="nav-group" key={label}>
            <h2>{label}</h2>
            {items.map(({ to, label, icon: NavIcon }) => (
              <Link
                key={to}
                to={to}
                aria-current={current.to === to ? "page" : undefined}
                className="archive-nav-link"
                title={label}
                onClick={() => setNavOpen(false)}
              >
                <NavIcon size={18} aria-hidden />
                <span>{label}</span>
              </Link>
            ))}
          </div>
        ))}
      </nav>
      <div className="nav-utilities">
        <button
          title="Chart settings"
          onClick={() => {
            setNavOpen(false);
            setSettingsOpen(true);
          }}
        >
          <SlidersHorizontal size={17} />
          <span>Chart settings</span>
        </button>
        <button onClick={toggle} title="Switch theme">
          {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
          <span>{theme === "dark" ? "Light theme" : "Dark theme"}</span>
        </button>
        <button
          onClick={() => {
            setNavOpen(false);
            setHelpOpen(true);
          }}
          title="Keyboard shortcuts"
        >
          <Keyboard size={17} />
          <span>Keyboard shortcuts</span>
        </button>
      </div>
    </>
  );

  return (
    <ViewPrefsContext.Provider value={viewPrefs}>
      <div className="app-shell archive-shell">
        <a className="skip-link" href="#main-content">
          Skip to content
        </a>
        <aside className="archive-sidebar no-print">{navigation(false)}</aside>
        {navOpen && (
          <Modal
            titleId="mobile-menu-title"
            className="archive-drawer"
            onClose={() => setNavOpen(false)}
          >
            <span id="mobile-menu-title" className="sr-only">
              Archive navigation
            </span>
            {navigation(true)}
          </Modal>
        )}
        <div className="archive-workspace">
          <header className="archive-topbar no-print">
            <button
              className="mobile-nav-toggle"
              aria-label="Open navigation"
              onClick={() => setNavOpen(true)}
            >
              <Menu size={21} />
            </button>
            <div className="archive-crumb">
              <span>{browse.includes(current) ? "Archive" : "Workspace"}</span>
              <ChevronRight size={14} aria-hidden="true" />
              <strong>{current.label}</strong>
            </div>
            <button
              className="archive-search"
              aria-label="Search people or run a command"
              onClick={() => setPaletteOpen(true)}
            >
              <Search size={16} />
              <span>Search archive…</span>
              <kbd>⌘ K</kbd>
            </button>
            <button className="btn btn-primary add-person-action" onClick={addPerson}>
              <Plus size={16} /> Add person
            </button>
          </header>
          <main
            ref={mainRef}
            id="main-content"
            tabIndex={-1}
            className={chart ? "chart-workspace" : "page-workspace"}
          >
            <Outlet />
          </main>
        </div>
        {adding && (
          <Modal titleId="add-person-title" onClose={cancelCreate}>
            <div className="dialog-heading">
              <h2 id="add-person-title">Add a person</h2>
              <button className="icon-btn" aria-label="Close" onClick={cancelCreate}>
                <X size={18} />
              </button>
            </div>
            <PersonForm
              mode="create"
              onCancel={cancelCreate}
              onDone={(pid) => navigate(personUrl(pid), { replace: true })}
            />
          </Modal>
        )}
        <CommandPalette
          open={paletteOpen}
          onClose={() => setPaletteOpen(false)}
          onToggleTheme={toggle}
        />
        <ShortcutHelp open={helpOpen} onClose={() => setHelpOpen(false)} />
        {settingsOpen && (
          <ChartSettings
            showDepth
            treePreset={
              chart && readStudioView(params) === "tree" ? readTreePreset(params) : undefined
            }
            onClose={() => setSettingsOpen(false)}
          />
        )}
      </div>
    </ViewPrefsContext.Provider>
  );
}
