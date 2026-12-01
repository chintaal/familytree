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
  await page.getByRole("link", { name: "Family tree", exact: true }).click();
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
  await expect(settings.getByText("Ancestor generations")).toBeVisible();
  await settings.getByRole("button", { name: "Person cards", exact: true }).click();
  await settings.getByRole("switch", { name: "Show portraits" }).click();
  await settings.getByRole("button", { name: "Layout", exact: true }).click();
  await expect(settings.getByRole("button", { name: "Left to right" })).toBeVisible();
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

test("clicking a spouse opens both family branches and Tree settings narrow the chart", async ({
  page,
  request,
}) => {
  const make = async (name: string, motherPid?: string) => {
    const response = await request.post("/api/persons", { data: { name, motherPid } });
    expect(response.status()).toBe(201);
    return ((await response.json()) as PersonView).pid;
  };
  const elder = await make("Tree Grandparent");
  const mother = await make("Tree Parent", elder);
  const focus = await make("Tree Focus", mother);
  const aunt = await make("Tree Aunt", elder);
  const cousin = await make("Tree Cousin", aunt);
  const inLaw = await make("Tree In-law");
  const spouse = await make("Tree Spouse", inLaw);
  const spouseSibling = await make("Tree Spouse Sibling", inLaw);
  const otherPartner = await make("Tree Other Partner");
  for (const partnerB of [cousin, otherPartner]) {
    const response = await request.post("/api/marriages", { data: { partnerA: spouse, partnerB } });
    expect(response.ok()).toBeTruthy();
  }

  const node = (pid: string) => page.getByTestId(`rf__node-${pid}`);
  await page.goto(`/?view=tree&focus=${focus}`);
  await expect(node(cousin)).toBeVisible();
  await expect(node(spouse)).toBeVisible();
  await expect(node(inLaw)).toHaveCount(0);
  await node(spouse).click();
  await expect(page).toHaveURL(new RegExp(`focus=${spouse}(?:&|$)`));
  for (const pid of [spouse, cousin, otherPartner, elder, inLaw, spouseSibling]) {
    await expect(node(pid)).toBeVisible();
  }

  await page.locator(".studio-toolbar").getByRole("button", { name: "Chart settings" }).click();
  const settings = page.getByRole("dialog", { name: "Chart settings" });
  await settings.getByRole("switch", { name: "Show spouses’ family branches" }).click();
  await settings.getByRole("button", { name: "Layout", exact: true }).click();
  await expect(settings.getByRole("button", { name: "Separated", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await settings.getByRole("button", { name: "Wide", exact: true }).click();
  await settings.getByRole("button", { name: "Done" }).click();
  await expect(node(elder)).toHaveCount(0);
  await expect(node(cousin)).toBeVisible();
  await expect(node(inLaw)).toBeVisible();
  await page.reload();
  await expect(node(cousin)).toBeVisible();
  await expect(node(elder)).toHaveCount(0);
  await page.locator(".studio-toolbar").getByRole("button", { name: "Chart settings" }).click();
  await settings.getByRole("button", { name: "Layout", exact: true }).click();
  await expect(settings.getByRole("button", { name: "Wide", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await settings.getByRole("button", { name: "Done" }).click();
  await node(cousin).press("Enter");
  await expect(page).toHaveURL(new RegExp(`focus=${cousin}(?:&|$)`));
  await expect(node(elder)).toBeVisible();
  await expect(node(inLaw)).toHaveCount(0);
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

test("relationship search results stay clickable on a narrow screen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 720 });
  await page.goto("/path");

  await page.getByPlaceholder("Pick first person…").fill("Asha Test");
  const first = page.getByRole("button", { name: /Asha Test/ });
  await expect(first).toBeInViewport({ ratio: 1 });
  await first.click();

  await page.getByPlaceholder("Pick second person…").fill("Dev Test");
  const second = page.getByRole("button", { name: /Dev Test/ }).filter({ hasText: child.pid });
  await expect(second).toBeInViewport({ ratio: 1 });
  await second.click();

  await expect(page).toHaveURL(`/path?from=${parent.pid}&to=${child.pid}`);
});

test("Studio charts export full images and prepare printable output", async ({ page }) => {
  for (const view of ["tree", "pedigree", "graph"]) {
    await test.step(view, async () => {
      await page.goto(`/?view=${view}&focus=${parent.pid}&side=Test`);
      await page.locator(".studio-toolbar summary").filter({ hasText: "Export" }).click();
      await expect(page.locator(".react-flow__node").first()).toBeVisible();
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

test("Tree presets keep the focus and save layout and card choices", async ({ page, request }) => {
  const response = await request.post("/api/persons", {
    data: { name: "Preset Grandchild", fatherPid: child.pid },
  });
  expect(response.status()).toBe(201);
  const { pid: grandchild } = (await response.json()) as PersonView;
  const node = (pid: string) => page.getByTestId(`rf__node-${pid}`);
  await page.goto(`/?view=tree&focus=${child.pid}`);
  const preset = page.getByRole("combobox", { name: "Tree layout", exact: true });
  await expect(preset).toHaveValue("branches");
  await preset.selectOption("descendants");
  await expect(node(child.pid)).toBeVisible();
  await expect(node(grandchild)).toBeVisible();
  await expect(node(parent.pid)).toHaveCount(0);

  const settingsButton = page
    .locator(".studio-toolbar")
    .getByRole("button", { name: "Chart settings" });
  const settings = page.getByRole("dialog", { name: "Chart settings" });
  await settingsButton.click();
  await settings.getByRole("button", { name: "Person cards", exact: true }).click();
  await settings.getByRole("button", { name: "Pill", exact: true }).click();
  await settings.getByRole("button", { name: "Outline", exact: true }).click();
  await settings.getByRole("button", { name: "Layout", exact: true }).click();
  await settings.getByRole("button", { name: "Wide", exact: true }).click();
  await settings.getByRole("button", { name: "Straight", exact: true }).click();
  await settings.getByRole("button", { name: "Done" }).click();
  await expect(node(child.pid).locator(".rf-card")).toHaveCSS("border-radius", "1000px");
  await expect(node(child.pid).locator(".rf-card")).toHaveCSS("border-top-width", "2px");
  await expect(page.locator(".react-flow__edge-straight")).toHaveCount(1);

  await preset.selectOption("ancestors");
  await expect(node(parent.pid)).toBeVisible();
  await expect(node(grandchild)).toHaveCount(0);
  await preset.selectOption("hourglass");
  await expect(node(parent.pid)).toBeVisible();
  await expect(node(grandchild)).toBeVisible();
  await expect(page).toHaveURL(
    new RegExp(`tree=hourglass.*focus=${child.pid}|focus=${child.pid}.*tree=hourglass`),
  );
  await settingsButton.click();
  await settings.getByRole("button", { name: "Layout", exact: true }).click();
  await expect(
    settings
      .getByRole("group", { name: "Branch spacing" })
      .getByRole("button", { name: "Compact" }),
  ).toHaveAttribute("aria-pressed", "true");
  await settings.getByRole("button", { name: "Done" }).click();
  await page.reload();
  await expect(preset).toHaveValue("hourglass");
  await expect(node(child.pid).locator(".rf-card")).toHaveCSS("border-radius", "1000px");
  await preset.selectOption("descendants");
  await settingsButton.click();
  await settings.getByRole("button", { name: "Layout", exact: true }).click();
  await expect(settings.getByRole("button", { name: "Wide", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await settings.getByRole("button", { name: "Done" }).click();

  await page.locator(".studio-toolbar summary").filter({ hasText: "Export" }).click();
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download SVG" }).click();
  const download = await downloading;
  expect(await readFile((await download.path())!, "utf8")).toMatch(
    /rx="70"[^>]+stroke-width="2px"/,
  );
});

test("Tree can connect shared children to the actual marriage line or to each parent", async ({
  page,
  request,
}) => {
  async function make(name: string, fields = {}) {
    const response = await request.post("/api/persons", { data: { name, ...fields } });
    expect(response.status()).toBe(201);
    return ((await response.json()) as PersonView).pid;
  }
  const father = await make("Connector Father", { gender: "M" });
  const mother = await make("Connector Mother", { gender: "F" });
  const sharedChild = await make("Connector Shared Child", {
    fatherPid: father,
    motherPid: mother,
  });
  await make("Connector Single Parent Child", { fatherPid: father });
  expect(
    (await request.post("/api/marriages", { data: { partnerA: father, partnerB: mother } })).ok(),
  ).toBeTruthy();

  await page.goto(`/?view=tree&focus=${father}`);
  const joined = page.locator(".react-flow__edge-marriage-child .react-flow__edge-path");
  const direct = page.locator(".react-flow__edge-smoothstep .react-flow__edge-path");
  const marriage = page.locator(".react-flow__edge-straight .react-flow__edge-path");
  async function expectMarriageJunction(reverse = false) {
    await expect(joined).toHaveCount(1);
    const [midX, midY] = await marriage.evaluate((el: SVGPathElement) => {
      const midpoint = el.getPointAtLength(el.getTotalLength() / 2);
      return [midpoint.x, midpoint.y];
    });
    const [x, y] = await joined.evaluate((el: SVGPathElement, toMarriage) => {
      const point = el.getPointAtLength(toMarriage ? el.getTotalLength() : 0);
      return [point.x, point.y];
    }, reverse);
    expect(x).toBeCloseTo(midX);
    expect(y).toBeCloseTo(midY);
    await expect(marriage).toHaveCSS("stroke-dasharray", "5px, 4px");
  }
  await expectMarriageJunction();
  await expect(direct).toHaveCount(1);

  const toolbar = page.locator(".studio-toolbar");
  const settings = page.getByRole("dialog", { name: "Chart settings" });
  async function setConnection(choice: "Each parent" | "Marriage line") {
    await toolbar.getByRole("button", { name: "Chart settings" }).click();
    await settings.getByRole("button", { name: "Layout", exact: true }).click();
    await settings.getByRole("button", { name: choice, exact: true }).click();
    await settings.getByRole("button", { name: "Done" }).click();
  }
  await setConnection("Each parent");
  await page.reload();
  await expect(direct).toHaveCount(3);
  await expect(joined).toHaveCount(0);
  await setConnection("Marriage line");
  await expectMarriageJunction();

  await page.goto(`/?view=tree&tree=ancestors&focus=${sharedChild}`);
  await expectMarriageJunction(true);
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

test("a focused chart starts with the canvas in view and inspection is explicit on a phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/?view=tree&tree=hourglass&focus=${child.pid}`);
  await expect(page.locator(".react-flow__node").first()).toBeInViewport();
  await expect(page.locator(".studio-inspector")).toHaveCount(0);
  const inspect = page.getByRole("button", { name: "Inspect Dev Test" });
  await inspect.click();
  await expect(page.locator(".studio-inspector")).toBeVisible();
  await expect(page.locator(".react-flow__node.selected")).toBeInViewport({ ratio: 0.75 });
  await page.keyboard.press("Escape");
  await expect(page.locator(".studio-inspector")).toHaveCount(0);
  await expect(inspect).toHaveAttribute("aria-pressed", "false");
});

test("profile editing and photo filtering expose their primary actions on a phone", async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?new=1");
  const dialog = page.getByRole("dialog", { name: "Add a person" });
  await expect(dialog.getByRole("button", { name: "Add person", exact: true })).toBeInViewport();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);

  await page.goto(`/person/${child.pid}?edit=1`);
  await page.getByLabel("Full name").fill("Dev Updated");
  const update = await request.put(`/api/persons/${child.pid}`, { data: { place: "New Place" } });
  expect(update.ok()).toBeTruthy();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("heading", { name: "Dev Updated" })).toBeVisible();
  await expect(page.locator(".profile-vitals")).toContainText("New Place");

  await page.goto("/gallery");
  await expect(page.getByRole("searchbox", { name: "Search photos" })).toBeVisible();
  await expect(page.getByLabel("Decade taken")).toBeHidden();
  await page.getByRole("button", { name: "Filters", exact: true }).click();
  await expect(page.getByLabel("Decade taken")).toBeVisible();
});
