import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { MarriageRow } from "@ft/shared";
import { api } from "../lib/api.ts";
import { PersonPicker } from "./PersonPicker.tsx";
import { MutationError, QueryError } from "./QueryState.tsx";

export function MarriagesPanel({ pid }: { pid: string }) {
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ["marriages"], queryFn: api.marriages });
  const { data: people } = useQuery({ queryKey: ["persons-all"], queryFn: () => api.persons() });
  const [partner, setPartner] = useState<string | null>(null),
    [partnerName, setPartnerName] = useState<string | null>(null);
  const [date, setDate] = useState(""),
    [place, setPlace] = useState(""),
    [status, setStatus] = useState("unknown"),
    [primary, setPrimary] = useState(false);
  const [open, setOpen] = useState(false);
  const save = useMutation({
    mutationFn: () =>
      api.saveMarriage({
        partnerA: pid,
        partnerB: partner!,
        isPrimary: primary,
        date: date || null,
        place: place || null,
        status,
      }),
    onSuccess: () => {
      qc.invalidateQueries();
      setOpen(false);
    },
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.removeMarriage(id),
    onSuccess: () => qc.invalidateQueries(),
  });
  const edit = (m?: MarriageRow) => {
    const other = m ? (m.partnerA === pid ? m.partnerB : m.partnerA) : null;
    setPartner(other);
    setPartnerName(people?.find((p) => p.pid === other)?.name ?? null);
    setDate(m?.date ?? "");
    setPlace(m?.place ?? "");
    setStatus(m?.status ?? "unknown");
    setPrimary(m?.isPrimary ?? false);
    setOpen(true);
    save.reset();
  };
  return (
    <section className="card section-stack no-print">
      <div className="section-heading">
        <h2>Marriages & partners</h2>
        <button className="btn btn-sm" onClick={() => edit()}>
          Add partner
        </button>
      </div>
      {query.isError ? (
        <QueryError error={query.error} retry={() => query.refetch()} />
      ) : (
        query.data
          ?.filter((m) => m.partnerA === pid || m.partnerB === pid)
          .map((m) => {
            const other = m.partnerA === pid ? m.partnerB : m.partnerA;
            return (
              <div className="list-row" key={m.id}>
                <div className="grow">
                  <Link className="text-link" to={`/person/${other}`}>
                    {people?.find((p) => p.pid === other)?.name ?? other}
                  </Link>
                  <div className="muted">
                    {[m.status, m.date, m.place, m.isPrimary ? "Primary" : null]
                      .filter(Boolean)
                      .join(" · ") || "Details unknown"}
                  </div>
                </div>
                <button className="btn btn-sm" onClick={() => edit(m)}>
                  Edit
                </button>
                <button
                  className="btn btn-sm"
                  disabled={remove.isPending}
                  onClick={() => {
                    if (confirm("Remove this partner link? It can be restored from History."))
                      remove.mutate(m.id);
                  }}
                >
                  Remove
                </button>
              </div>
            );
          })
      )}
      {!query.isPending && !query.data?.some((m) => m.partnerA === pid || m.partnerB === pid) && (
        <p className="muted">No partner links recorded.</p>
      )}
      {open && (
        <form
          className="section-stack"
          onSubmit={(e) => {
            e.preventDefault();
            if (partner) save.mutate();
          }}
        >
          <label className="field">
            <span>Partner</span>
            <PersonPicker
              excludePid={pid}
              value={partner}
              valueName={partnerName}
              onChange={(p, n) => {
                setPartner(p);
                setPartnerName(n);
              }}
            />
          </label>
          <div className="form-row">
            <label className="field grow">
              <span>Marriage date</span>
              <input
                className="input"
                value={date}
                placeholder="YYYY-MM-DD or partial date"
                maxLength={100}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
            <label className="field grow">
              <span>Place</span>
              <input
                className="input"
                value={place}
                maxLength={500}
                onChange={(e) => setPlace(e.target.value)}
              />
            </label>
            <label className="field">
              <span>Status</span>
              <select className="input" value={status} onChange={(e) => setStatus(e.target.value)}>
                {["unknown", "married", "divorced", "separated", "widowed"].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
          </div>
          <label>
            <input
              type="checkbox"
              checked={primary}
              onChange={(e) => setPrimary(e.target.checked)}
            />{" "}
            Primary partner for both people
          </label>
          <div className="form-row">
            <button className="btn btn-primary" disabled={!partner || save.isPending}>
              Save partner
            </button>
            <button type="button" className="btn" onClick={() => setOpen(false)}>
              Cancel
            </button>
          </div>
        </form>
      )}
      <MutationError error={save.error || remove.error} />
    </section>
  );
}
