import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";

const csv =
  'PID,Name,Gender,FatherPID,MotherPID,Comment\r\nT_PARENT,"மீனா, Parent",female,DNA,DNA,"First line\r\nSecond line"\r\nT_CHILD,Child,U,,T_PARENT,Imported\r\n';

test("add/update reviews changes and rejects conflicts without replacing the family", async ({
  page,
  request,
}) => {
  const created = await request.post("/api/persons", {
    data: { name: "Update original name", comment: "Keep this note" },
  });
  expect(created.status()).toBe(201);
  const { pid } = await created.json();
  await page.setViewportSize({ width: 420, height: 900 });
  await page.goto("/import-export");
  await page.getByRole("radio", { name: /Add\/update records/ }).check();
  const input = page.getByLabel("Choose family data file");
  const chooseCsv = (value: string) =>
    input.setInputFiles({
      name: "updates.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(value),
    });
  const apply = page.getByRole("button", { name: "Apply updates", exact: true });
  await chooseCsv(`PID,Name,FatherPID\n${pid},Conflicting name,NOT_FOUND\n`);
  await expect(page.getByRole("alert")).toContainText("NOT_FOUND");
  await expect(apply).toBeDisabled();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await chooseCsv(`PID,Name,Comment\n${pid},Update new name,\nT_UPDATE_ADDED,Added person,\n`);
  await page.getByText("Review affected people", { exact: true }).click();
  await expect(page.locator("del")).toHaveText("Update original name");
  await expect(page.locator("ins")).toHaveText("Update new name");
  await expect(apply).toBeDisabled();
  await page.getByRole("checkbox", { name: /verified that matching IDs/ }).check();
  await apply.click();
  await expect(page.getByText("Family updates applied", { exact: true })).toBeVisible();
  const person = () => request.get(`/api/persons/${pid}`).then((response) => response.json());
  expect(await person()).toMatchObject({ name: "Update new name", comment: "Keep this note" });
  expect((await request.get("/api/persons/T_UPDATE_ADDED")).status()).toBe(200);
  await page.getByRole("button", { name: "Undo import", exact: true }).click();
  await expect(page.getByText("Previous family restored", { exact: true })).toBeVisible();
  expect(await person()).toMatchObject({ name: "Update original name" });
  expect((await request.get("/api/persons/T_UPDATE_ADDED")).status()).toBe(404);
});

test("import previews are reviewable, cancel and same-file retry work, confirmed replacement can be undone", async ({
  page,
  request,
}) => {
  const created = await request.post("/api/persons", {
    data: { name: "Transfer original family", gender: "F" },
  });
  expect(created.status()).toBe(201);
  const original = await created.json();
  const baseline = await (await request.get("/api/meta")).json();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/import-export");
  const input = page.getByLabel("Choose family data file");
  await input.setInputFiles({
    name: "wrong.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Invalid"),
  });
  await expect(page.getByRole("alert")).toContainText("Choose an .xlsm");
  await input.setInputFiles({ name: "family.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await expect(page.getByText("Ready to review", { exact: false })).toBeVisible();
  const importButton = page.getByRole("button", { name: "Import family", exact: true });
  await expect(importButton).toBeDisabled();
  expect((await (await request.get("/api/meta")).json()).persons).toBe(baseline.persons);
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(page.getByRole("button", { name: "Choose file", exact: true })).toBeVisible();
  await input.setInputFiles({ name: "family.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await expect(page.getByText("Ready to review", { exact: false })).toBeVisible();
  await page.getByText("Preview the first 2 people", { exact: true }).click();
  await expect(page.getByRole("cell", { name: "மீனா, Parent", exact: true })).toBeVisible();
  await page.getByRole("checkbox").check();
  await importButton.click();
  await expect(page.getByText("Your family has been imported", { exact: true })).toBeVisible();
  expect((await (await request.get("/api/meta")).json()).persons).toBe(2);
  expect((await (await request.get("/api/persons/T_CHILD")).json()).motherPid).toBe("T_PARENT");
  await expect(page.getByRole("link", { name: "View people", exact: true })).toHaveAttribute(
    "href",
    "/data",
  );
  await page.screenshot({
    path: test.info().outputPath("import-export-success.png"),
    fullPage: true,
  });
  await page.getByRole("button", { name: "Undo import", exact: true }).click();
  await expect(page.getByText("Previous family restored", { exact: true })).toBeVisible();
  expect((await (await request.get("/api/meta")).json()).persons).toBe(baseline.persons);
  expect((await (await request.get(`/api/persons/${original.pid}`)).json()).name).toBe(
    "Transfer original family",
  );
  expect(errors).toEqual([]);
});

test("all four downloads can be previewed again and export failures are visible", async ({
  page,
  request,
}) => {
  const meta = await (await request.get("/api/meta")).json();
  if (!meta.persons) await request.post("/api/persons", { data: { name: "Download test person" } });
  const count = (await (await request.get("/api/meta")).json()).persons;
  await page.goto("/import-export");
  for (const extension of ["xlsm", "xlsx", "csv", "ged"]) {
    const event = page.waitForEvent("download");
    await page.getByRole("button", { name: `Download .${extension}`, exact: true }).click();
    const download = await event;
    expect(download.suggestedFilename()).toMatch(new RegExp(`family-tree-.*\\.${extension}$`));
    const path = await download.path();
    expect(path).toBeTruthy();
    const bytes = await readFile(path!);
    const preview = await request.post("/api/import", {
      multipart: {
        file: {
          name: download.suggestedFilename(),
          mimeType: "application/octet-stream",
          buffer: bytes,
        },
        preview: "true",
      },
    });
    expect(preview.status(), await preview.text()).toBe(200);
    expect((await preview.json()).report.persons).toBe(count);
    await expect(page.getByRole("status")).toContainText("Download prepared");
  }
  await page.route("**/api/export?format=csv", (route) =>
    route.fulfill({
      status: 500,
      contentType: "application/json",
      body: JSON.stringify({ error: "Export temporarily unavailable" }),
    }),
  );
  await page.getByRole("button", { name: "Download .csv", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Export temporarily unavailable");
  expect((await (await request.get("/api/meta")).json()).persons).toBe(count);
});

test("malformed upload can be corrected and narrow layouts keep controls within the page", async ({
  page,
  request,
}) => {
  const count = (await (await request.get("/api/meta")).json()).persons;
  await page.setViewportSize({ width: 420, height: 900 });
  await page.goto("/import-export");
  const input = page.getByLabel("Choose family data file");
  await input.setInputFiles({
    name: "family.csv",
    mimeType: "text/csv",
    buffer: Buffer.from('PID,Name\nP1,"unclosed'),
  });
  await expect(page.getByRole("alert")).toContainText("unclosed");
  await input.setInputFiles({ name: "family.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await expect(page.getByText("Ready to review", { exact: false })).toBeVisible();
  await page.screenshot({
    path: test.info().outputPath("import-export-mobile.png"),
    fullPage: true,
  });
  expect(
    await page.locator(".transfer-page").evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
  ).toBe(true);
  await expect(page.getByRole("button", { name: "Import family", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "Remove selected file", exact: true }).click();
  await expect(page.getByRole("button", { name: "Choose file", exact: true })).toBeVisible();
  expect((await (await request.get("/api/meta")).json()).persons).toBe(count);
});
