import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  BookOpen,
  CalendarDays,
  ChevronRight,
  Image as ImageIcon,
  MapPin,
  Printer,
  Users,
} from "lucide-react";
import type { Person, PersonView, Portrait } from "@ft/shared";
import { PersonForm } from "../components/PersonForm.tsx";
import { AttachmentsPanel } from "../components/AttachmentsPanel.tsx";
import { usePhotoPortrait } from "../components/PhotoCollection.tsx";
import { CitationsPanel } from "../components/CitationsPanel.tsx";
import { CustomFieldsPanel } from "../components/CustomFieldsPanel.tsx";
import {
  LifeRecordsPanel,
  SocialLinksPanel,
  ResearchPanel,
} from "../components/LifeRecordsPanel.tsx";
import { MarriagesPanel } from "../components/MarriagesPanel.tsx";
import { QueryError } from "../components/QueryState.tsx";
import { PersonContextMenu } from "../components/PersonContextMenu.tsx";
import { RollupPanel } from "../components/RollupPanel.tsx";
import { FamilyResume } from "../components/FamilyResume.tsx";
import { IconLabel } from "../components/icons.tsx";
import { api, photoApi, type Relatives } from "../lib/api.ts";
import { formatDate, genderLabel, initials } from "../lib/format.ts";
import { cousinsUrl, focusInView, personUrl } from "../lib/links.ts";
import "./PersonPage.css";

const sections = [
  ["record", "Record"],
  ["custom-fields", "Custom fields"],
  ["life", "Life events"],
  ["family", "Family"],
  ["photos", "Photos & documents"],
  ["sources", "Evidence"],
] as const;

function RecordFacts({ person }: { person: PersonView }) {
  const facts = [
    ["Date of birth", person.dob ? formatDate(person.dob) : null],
    ["Place", person.place],
    ["Gender", genderLabel(person.gender)],
    ["Branch / side", person.whoseSide],
    ["Sibling number", person.siblingNumber],
    ["Identity confirmed", person.identity === null ? null : person.identity ? "Yes" : "No"],
    ["Sort order", person.sortOrder],
  ] as const;
  const missing = facts.filter(([, v]) => v === null).map(([label]) => label);
  return (
    <>
      <dl className="profile-facts">
        {facts
          .filter(([, v]) => v !== null)
          .map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
      </dl>
      {person.comment && (
        <div className="profile-notes">
          <h3>Notes</h3>
          <p>{person.comment}</p>
        </div>
      )}
      {!!missing.length && (
        <details className="profile-missing">
          <summary>Unrecorded fields ({missing.length})</summary>
          <p>{missing.join(" · ")}</p>
        </details>
      )}
    </>
  );
}

function FamilyList({ relatives, primary }: { relatives: Relatives; primary: string | null }) {
  const members: { person: Person; role: string }[] = [];
  if (relatives.father) members.push({ person: relatives.father, role: "Father" });
  if (relatives.mother) members.push({ person: relatives.mother, role: "Mother" });
  for (const person of relatives.spouses)
    members.push({ person, role: person.pid === primary ? "Primary partner" : "Partner" });
  for (const person of relatives.children) members.push({ person, role: "Child" });
  for (const person of relatives.siblings) members.push({ person, role: "Sibling" });
  return members.length ? (
    <ul className="profile-family-list">
      {members.map(({ person, role }) => (
        <li key={role + person.pid}>
          <Link to={personUrl(person.pid)}>
            <span className="relative-avatar" aria-hidden="true">
              {initials(person.name)}
            </span>
            <span>
              <strong>{person.name}</strong>
              <small>{role}</small>
            </span>
          </Link>
          <PersonContextMenu pid={person.pid} name={person.name} />
        </li>
      ))}
    </ul>
  ) : (
    <p className="muted">No immediate family links have been recorded.</p>
  );
}

function PortraitLink({ person, portrait }: { person: Person; portrait?: Portrait | null }) {
  const [failed, setFailed] = useState(false);
  return (
    <a
      className="profile-portrait"
      href="#photos"
      aria-label={
        portrait ? `Portrait of ${person.name}, go to photos` : "Go to photos and documents"
      }
    >
      {portrait && !failed ? (
        <img
          src={photoApi.portraitUrl(person.pid, portrait)}
          alt={`Portrait of ${person.name}`}
          onError={() => setFailed(true)}
        />
      ) : (
        <span aria-hidden="true">{initials(person.name)}</span>
      )}
      <span className="portrait-camera" aria-hidden="true">
        <ImageIcon size={14} />
      </span>
    </a>
  );
}

export function PersonPage() {
  const { pid = "" } = useParams();
  const query = useQuery({ queryKey: ["person", pid], queryFn: () => api.person(pid) });
  if (query.isError) return <QueryError error={query.error} retry={() => query.refetch()} />;
  if (!query.data)
    return (
      <p className="muted" role="status">
        Loading person…
      </p>
    );
  return <PersonProfile key={pid} person={query.data} />;
}

function PersonProfile({ person }: { person: PersonView }) {
  const { pid } = person;
  const { hash } = useLocation();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const editing = params.get("edit") === "1";
  const setEditing = (nextOpen: boolean) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (nextOpen) next.set("edit", "1");
        else next.delete("edit");
        return next;
      },
      { replace: true },
    );
  const relatives = useQuery({ queryKey: ["relatives", pid], queryFn: () => api.relatives(pid) });
  const events = useQuery({ queryKey: ["events", pid], queryFn: () => api.events.list(pid) });
  const portrait = usePhotoPortrait(pid);
  const [explore, setExplore] = useState(false);
  useEffect(() => {
    const id = hash.slice(1);
    if (sections.some(([key]) => key === id))
      document.getElementById(id)?.scrollIntoView({ block: "start", inline: "nearest" });
  }, [hash]);
  const births = events.data?.filter((e) => e.pid === pid && e.kind === "birth") ?? [];
  const birth = births.find((e) => e.preferred)?.date || person.dob;
  const death = events.data?.find((e) => e.pid === pid && e.kind === "death" && e.preferred)?.date;
  return (
    <div className="profile">
      <header className="profile-hero">
        <nav className="profile-breadcrumb" aria-label="Breadcrumb">
          <Link to="/data">
            <Users size={14} aria-hidden="true" />
            People
          </Link>
          <ChevronRight size={13} aria-hidden="true" />
          <span>{pid}</span>
        </nav>
        <div className="profile-identity">
          <PortraitLink
            key={JSON.stringify(portrait.data)}
            person={person}
            portrait={portrait.data}
          />
          <div className="profile-intro">
            <p className="profile-generation">Generation {person.generation}</p>
            <h1 dir="auto">{person.name}</h1>
            <div className="profile-vitals">
              <span className="profile-status" data-living={person.alive}>
                {person.alive === null ? "Status unknown" : person.alive ? "Living" : "Deceased"}
              </span>
              {birth && (
                <span>
                  <CalendarDays size={15} aria-hidden="true" />
                  Born {formatDate(birth)}
                </span>
              )}
              {death && <span>Died {formatDate(death)}</span>}
              {person.place && (
                <span>
                  <MapPin size={14} aria-hidden="true" />
                  {person.place}
                </span>
              )}
              {births.length > 1 && (
                <Link to={{ search: params.toString(), hash: "#life" }}>
                  {births.length} birth accounts
                </Link>
              )}
            </div>
          </div>
          <button className="btn profile-edit" onClick={() => setEditing(!editing)}>
            <IconLabel name="edit" size={14}>
              {editing ? "Cancel" : "Edit"}
            </IconLabel>
          </button>
        </div>
        <nav className="profile-actions" aria-label="Explore family tree">
          <Link className="btn btn-primary" to={focusInView(pid, "tree")}>
            <IconLabel name="tree">Family tree</IconLabel>
          </Link>
          <Link className="btn" to={focusInView(pid, "pedigree")}>
            <IconLabel name="pedigree">Ancestors</IconLabel>
          </Link>
          <Link className="btn" to={focusInView(pid, "graph")}>
            <IconLabel name="graph">Graph</IconLabel>
          </Link>
          <Link className="btn" to={cousinsUrl(pid)}>
            <IconLabel name="cousins">Cousins</IconLabel>
          </Link>
        </nav>
      </header>
      <nav className="profile-sections no-print" aria-label="Profile sections">
        {sections.map(([id, label]) => (
          <Link
            key={id}
            to={{ search: params.toString(), hash: `#${id}` }}
            aria-current={hash === `#${id}` ? "location" : undefined}
          >
            {label}
          </Link>
        ))}
      </nav>
      <div className="person-page">
        <div className="profile-column profile-main">
          <section id="record" className="card section-stack">
            <h2 className="profile-section-title">
              <BookOpen size={18} aria-hidden="true" />
              {editing ? "Edit person" : "Personal record"}
            </h2>
            {editing ? (
              <PersonForm
                mode="edit"
                initial={person}
                onDone={() => setEditing(false)}
                onCancel={() => setEditing(false)}
                onDeleted={() => navigate("/data")}
              />
            ) : (
              <RecordFacts person={person} />
            )}
          </section>
          <div id="custom-fields">
            <CustomFieldsPanel pid={pid} />
          </div>
          <div id="life">
            <LifeRecordsPanel pid={pid} />
          </div>
          <div id="family-links" className="profile-column">
            <MarriagesPanel pid={pid} />
            <SocialLinksPanel pid={pid} />
          </div>
          <div id="photos">
            <AttachmentsPanel pid={pid} />
          </div>
          <div id="sources" className="profile-column">
            <CitationsPanel person={person} />
            <ResearchPanel pid={pid} />
          </div>
        </div>
        <aside className="profile-column profile-sidebar" aria-label="Family summary">
          <section id="family" className="card section-stack">
            <h2 className="profile-section-title">
              <Users size={18} aria-hidden="true" />
              Immediate family
            </h2>
            {relatives.isError ? (
              <QueryError error={relatives.error} retry={() => relatives.refetch()} />
            ) : relatives.data ? (
              <FamilyList relatives={relatives.data} primary={person.spousePid} />
            ) : (
              <p className="muted" role="status">
                Loading family…
              </p>
            )}
            <a className="text-link" href="#family-links">
              Manage family links
            </a>
          </section>
          <div className="profile-summary">
            <FamilyResume pid={pid} />
            <button className="btn btn-sm no-print" onClick={() => window.print()}>
              <Printer size={14} aria-hidden="true" />
              Print résumé
            </button>
          </div>
          <details
            className="card section-stack kinship-details"
            onToggle={(e) => setExplore(e.currentTarget.open)}
          >
            <summary>Explore extended family</summary>
            {explore && <RollupPanel pid={pid} />}
          </details>
        </aside>
      </div>
    </div>
  );
}
