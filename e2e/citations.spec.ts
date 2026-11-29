import { expect, test } from "@playwright/test";
import type { PersonView } from "../shared/types.ts";

test("profile creates, edits, reuses and removes evidence, and History restores it", async ({
  page,
  request,
}) => {
  const create = async (data: object) => {
    const r = await request.post("/api/persons", { data });
    expect(r.status()).toBe(201);
    return (await r.json()) as PersonView;
  };
  const parent = await create({ name: "Register Parent", dob: "1960" });
  const child = await create({ name: "Register Child", fatherPid: parent.pid });
  const uploaded = await request.post(`/api/persons/${parent.pid}/attachments`, {
    multipart: {
      file: { name: "register.txt", mimeType: "text/plain", buffer: Buffer.from("Birth register") },
    },
  });
  expect(uploaded.status()).toBe(201);
  const { id } = await uploaded.json();
  const exact = { exact: true };
  await page.goto(`/person/${parent.pid}`);
  await page.getByRole("button", { name: "New source", ...exact }).click();
  await page.getByLabel("Source title").fill("Local register");
  await page.getByLabel("Source details").fill("Volume 3");
  await page.getByLabel("Source attachment (optional)").selectOption(id);
  await page.getByRole("button", { name: "Save source", ...exact }).click();
  await expect(page.getByText("Volume 3", exact)).toBeVisible();
  await page.getByRole("button", { name: "Add citation", ...exact }).click();
  await page.getByLabel("Locator (page, entry, or image)").fill("Page 42");
  await page.getByRole("button", { name: "Save citation", ...exact }).click();
  await expect(page.getByText("Local register · Page 42", exact)).toBeVisible();
  await page.getByRole("button", { name: "Edit citation", ...exact }).click();
  await page.getByLabel("Locator (page, entry, or image)").fill("Page 43");
  await page.getByRole("button", { name: "Save citation", ...exact }).click();
  await expect(page.getByText("Local register · Page 43", exact)).toBeVisible();
  await expect(page.getByRole("link", { name: "Download source attachment" })).toHaveAttribute(
    "href",
    `/api/attachments/${id}/file`,
  );

  await page.goto(`/person/${child.pid}`);
  await page.getByRole("button", { name: "Add citation", ...exact }).click();
  await page.getByLabel("Citation source").selectOption({ label: "Local register" });
  await page.getByRole("button", { name: "Save citation", ...exact }).click();
  const citation = page.getByRole("article").getByText("Father link: Register Parent", exact);
  await expect(citation).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Remove citation", ...exact }).click();
  await expect(page.getByText("No citations recorded yet.", exact)).toBeVisible();
  await page.goto("/history");
  await page
    .getByRole("button", { name: "Review restore", ...exact })
    .first()
    .click();
  await page.getByRole("button", { name: "Restore entire family", ...exact }).click();
  await expect(page.getByRole("status")).toContainText("Family state restored");
  await page.goto(`/person/${child.pid}`);
  await expect(citation).toBeVisible();
});
