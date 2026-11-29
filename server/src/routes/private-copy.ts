import { Hono } from "hono";
import { allPersons } from "../db/db.ts";
import { parseDate } from "../services/dates.ts";
import { reviewToken } from "../services/review-token.ts";
import { encodeCsv } from "../excel/csv.ts";

const omitted = [
  "People marked living or with unknown living status",
  "Person IDs, family links and branch labels",
  "Exact dates, places and coordinates",
  "Notes, custom fields, events and evidence",
  "Photographs, tags, filenames and embedded metadata",
  "Workbook template, sources and history",
];
function privateCopy() {
  const people = allPersons();
  const rows = people
    .filter((person) => person.alive === false)
    .map((person) => ({
      name: person.name,
      birthYear: parseDate(person.dob)?.year.toString().padStart(4, "0") ?? "",
    }))
    .sort((a, b) => a.name.localeCompare(b.name) || a.birthYear.localeCompare(b.birthYear));
  return {
    rows,
    omitted,
    excluded: people.length - rows.length,
    token: reviewToken("private-copy", "deceased-register-v1"),
  };
}

export const privateCopies = new Hono();
privateCopies.get("/private-copy/preview", (c) => c.json(privateCopy()));
privateCopies.get("/private-copy/download", (c) => {
  const copy = privateCopy();
  if (c.req.query("token") !== copy.token)
    return c.json({ error: "Review this copy again. The archive has changed." }, 409);
  if (!copy.rows.length) return c.json({ error: "There are no deceased people to include." }, 409);
  c.header("Content-Type", "text/csv; charset=utf-8");
  c.header("Content-Disposition", 'attachment; filename="deceased-family-register.csv"');
  return c.body(
    encodeCsv([["Name", "Birth year"], ...copy.rows.map((row) => [row.name, row.birthYear])]),
  );
});
