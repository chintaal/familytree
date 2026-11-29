import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";

test("map external columns, undo one profile edit and read an audience-filtered download", async ({
  page,
  request,
}) => {
  const record = await request.post("/api/persons", {
    data: {
      name: "Review Beth",
      alive: false,
      dob: "1930-04-01",
      comment: "Private diary reference",
    },
  });
  expect(record.status()).toBe(201);
  const { pid } = await record.json();
  await page.goto("/import-export");
  await page.getByRole("radio", { name: /Add\/update records/ }).check();
  await page.getByLabel("Choose source columns manually").check();
  await page
    .getByLabel("Choose family data file")
    .setInputFiles({
      name: "outside.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(`ID,Full name,Unknown extra\n${pid},Beth Mapped,ignore\n`),
    });
  await page.getByLabel("ID (column 1)", { exact: true }).selectOption("pid");
  await page.getByLabel("Full name (column 2)", { exact: true }).selectOption("name");
  await page.getByRole("button", { name: "Preview mapped updates" }).click();
  await page.getByText("Reviewed column mapping", { exact: true }).click();
  await expect(page.getByText("Unknown extra → Skipped")).toBeVisible();
  await page.getByLabel(/verified that matching IDs/).check();
  await page.getByRole("button", { name: "Apply updates" }).click();
  await expect(page.getByText("Family updates applied", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Preview restricted copy" }).click();
  await expect(page.getByRole("cell", { name: "Beth Mapped", exact: true })).toBeVisible();
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download restricted CSV" }).click();
  const dl = await downloading;
  expect(dl.suggestedFilename()).toBe("deceased-family-register.csv");
  const csv = await readFile((await dl.path())!, "utf8");
  expect(csv).toContain("Beth Mapped,1930");
  expect(csv).not.toContain("Private diary reference");
  const other = await request.post("/api/persons", { data: { name: "Recovery unrelated" } });
  const { pid: otherPid } = await other.json();
  await request.put(`/api/persons/${pid}`, { data: { name: "Beth edit" } });
  await request.put(`/api/persons/${otherPid}`, { data: { comment: "Later change" } });
  await page.goto("/history");
  await page
    .getByRole("listitem")
    .filter({ hasText: `Edit Beth Mapped (${pid})` })
    .getByRole("button", { name: "Review restore" })
    .click();
  await page.getByRole("button", { name: "Restore just this profile edit" }).click();
  await expect(page.getByRole("status")).toContainText("Profile edit restored");
  expect((await (await request.get(`/api/persons/${pid}`)).json()).name).toBe("Beth Mapped");
  expect((await (await request.get(`/api/persons/${otherPid}`)).json()).comment).toBe(
    "Later change",
  );
});
