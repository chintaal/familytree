import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import type { PersonView } from "../shared/types.ts";
let parent: PersonView, child: PersonView, duplicate: PersonView;
const errors: string[] = [];

test.beforeAll(async ({ request }) => {
  const make = async (body: object) => {
    const response = await request.post("/api/persons", { data: body });
    expect(response.status()).toBe(201);
    return response.json();
  };
  const now = new Date();
  const birth = `2000-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  parent = await make({
    name: "Asha Test",
    gender: "F",
    dob: "1960-05",
    alive: true,
    place: "Bengaluru",
    whoseSide: "Test",
  });
  child = await make({
    name: "Dev Test",
    gender: "M",
    dob: birth,
    alive: true,
    motherPid: parent.pid,
    place: "Pune",
    whoseSide: "Test",
  });
  duplicate = await make({ name: "Dev Test", comment: "Duplicate source note", whoseSide: "Test" });
});
test.beforeEach(async ({ page }) => {
  page.on("pageerror", (error) => errors.push(error.message));
});
test.afterEach(() => {
  expect(errors).toEqual([]);
});

test("profile editing validates links, attachment bytes preview and captions persist", async ({
  page,
}) => {
  await page.goto(`/person/${child.pid}`);
  await expect(page.getByRole("heading", { name: "Dev Test", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Edit", exact: true }).first().click();
  await page.getByLabel("Date of birth", { exact: true }).fill("2026-02-30");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("valid calendar date");
  await page.getByRole("button", { name: "Cancel", exact: true }).last().click();
  await page.locator('input[type="file"]').setInputFiles({
    name: "portrait.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADElEQVQImWNgaGAAAAEEAIEl6+oTAAAAAElFTkSuQmCC",
      "base64",
    ),
  });
  await page.getByRole("textbox", { name: "Caption", exact: true }).fill("Test family portrait");
  await page.getByRole("button", { name: "Attach file", exact: true }).click();
  const photo = page.getByRole("img", { name: "Test family portrait" });
  await expect(photo).toBeVisible();
  await expect(photo).toHaveJSProperty("naturalWidth", 1);
  await page.getByRole("button", { name: "Edit caption", exact: true }).click();
  await page.getByRole("textbox", { name: "Attachment caption" }).fill("Caption updated");
  await page.getByRole("button", { name: "Save caption", exact: true }).click();
  await expect(page.getByRole("img", { name: "Caption updated" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("img", { name: "Caption updated" })).toBeVisible();
  await page.getByRole("button", { name: "Use as portrait" }).click();
  await expect(page.getByRole("button", { name: "Clear portrait" })).toBeVisible();
  await page.setViewportSize({ width: 360, height: 640 });
  await page.getByRole("link", { name: "Descendant tree", exact: true }).click();
  const image = page.locator(".rf-card__portrait");
  await expect(image).toHaveJSProperty("naturalWidth", 1);
  await page.locator(".studio-toolbar summary").filter({ hasText: "Export" }).click();
  const exporting = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download SVG" }).click();
  const svg = await exporting;
  expect(await readFile((await svg.path())!, "utf8")).toContain("data:image/png;base64,");
  await page.locator(".studio-toolbar").getByRole("button", { name: "Chart settings" }).click();
  const settings = page.getByRole("dialog", { name: "Chart settings" });
  await expect(settings).toBeInViewport({ ratio: 1 });
  await settings.getByRole("switch", { name: "Show portraits" }).click();
  await settings.getByRole("button", { name: "Layout", exact: true }).click();
  await expect(settings.getByText("Tree depth")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(image).toHaveCount(0);
  await page.reload();
  await expect(page.locator(".rf-card__name").first()).toBeVisible();
  await expect(image).toHaveCount(0);
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Chart settings" }).click();
  await settings.getByRole("button", { name: "Restore chart defaults" }).click();
  await settings.getByRole("button", { name: "Done" }).click();
  await expect(image).toHaveJSProperty("naturalWidth", 1);
});

test("merge preview and history restoration are reviewable in the UI", async ({ page }) => {
  await page.goto(`/merge?target=${child.pid}&source=${duplicate.pid}`);
  await page.getByRole("button", { name: "Preview merge", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Dev Test → Dev Test" })).toBeVisible();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Merge people", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/person/${child.pid}$`));
  await expect(page.getByText("Duplicate source note", { exact: true })).toBeVisible();
  await page.goto("/history");
  await page.getByRole("button", { name: "Review restore", exact: true }).first().click();
  await page.getByRole("button", { name: "Restore entire family" }).click();
  await expect(page.getByRole("status")).toContainText("Family state restored");
  await page.goto(`/person/${duplicate.pid}`);
  await expect(page.getByRole("heading", { name: "Dev Test", exact: true })).toBeVisible();
});

test("timeline, manual place map and birthday calendar work", async ({ page }) => {
  await page.goto("/heritage");
  await expect(page.getByRole("heading", { name: "Family timeline" })).toBeVisible();
  await expect(page.getByText("1960-05", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Places", exact: true }).click();
  await page.getByRole("button", { name: /Bengaluru:|Bengaluru 1 people/ }).click();
  await page.getByLabel("Latitude (−90 to 90)").fill("12.97");
  await page.getByLabel("Longitude (−180 to 180)").fill("77.59");
  await page.getByRole("button", { name: "Save location", exact: true }).click();
  await expect(page.getByRole("button", { name: "Bengaluru: 1 people" })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("heritage-map.png"), fullPage: true });
  await page.getByRole("button", { name: "Birthdays", exact: true }).click();
  await expect(page.getByText("Today", { exact: false })).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download calendar" }).click();
  expect((await download).suggestedFilename()).toBe("family-birthdays.ics");
});

test("Studio charts export full images and prepare printable output", async ({ page }) => {
  for (const view of ["tree", "pedigree", "fan", "sunburst", "clusters", "graph"]) {
    await test.step(view, async () => {
      await page.goto(`/?view=${view}&focus=${parent.pid}&side=Test`);
      await page.locator(".studio-toolbar summary").filter({ hasText: "Export" }).click();
      if (["tree", "pedigree", "graph"].includes(view))
        await expect(page.locator(".react-flow__node").first()).toBeVisible();
      else await expect(page.locator("main svg").last()).toBeVisible();
      const download = page.waitForEvent("download");
      await page.getByRole("button", { name: "Download PNG", exact: true }).click();
      expect((await download).suggestedFilename()).toMatch(/\.png$/);
      await page.evaluate(() => {
        window.print = () => {};
      });
      await page.locator(".studio-toolbar summary").filter({ hasText: "Export" }).click();
      await page.getByRole("button", { name: "Print / PDF", exact: true }).click();
      await expect(page.locator(".chart-print-output img")).toHaveAttribute(
        "src",
        /^data:image\/png/,
      );
      await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
    });
  }
});

test("narrow profile and history remain usable", async ({ page }) => {
  await page.setViewportSize({ width: 700, height: 900 });
  await page.goto(`/person/${child.pid}`);
  await expect(page.getByRole("heading", { name: "Photos & documents" })).toBeVisible();
  await expect(page.locator("main")).toHaveJSProperty(
    "scrollWidth",
    await page.locator("main").evaluate((el) => el.clientWidth),
  );
  await page.goto("/history");
  await page.getByRole("button", { name: "Create backup", exact: true }).click();
  await expect(page.getByRole("link", { name: /familytree-.*Download/ })).toBeVisible();
});
