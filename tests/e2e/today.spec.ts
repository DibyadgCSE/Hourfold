import { expect, test, type Page } from "@playwright/test";
import {
  block,
  isPhone,
  openAdd,
  openToday,
  setClock,
  sheet,
  TODAY,
  TOMORROW,
} from "./day";
import { createPerson, planBlocks, savedBlocks, savedRecordings, signIn } from "./people";

test.use({ timezoneId: "Asia/Dhaka" });

let person: { id: string; email: string };

const thesis = {
  day: TODAY,
  name: "Thesis",
  plan_start: 960,
  plan_end: 1080,
  area: "Study",
};

test.beforeEach(async () => {
  person = await createPerson();
});

test("a block can be added, and taken away again", async ({ page }) => {
  await openToday(page, person);
  await expect(page.getByRole("heading", { name: "Nothing planned yet" })).toBeVisible();
  await expect(page.getByText("9h 40m left today")).toBeVisible();

  const dialog = await openAdd(page);
  await expect(dialog.getByLabel("From")).toHaveValue("14:30");
  await expect(dialog.getByLabel("To", { exact: true })).toHaveValue("15:30");
  await dialog.getByLabel("What").fill("Write the outline");
  await dialog.getByLabel("Area").selectOption("Study");
  await dialog.getByLabel("From").fill("16:00");
  await expect(dialog.getByLabel("To", { exact: true })).toHaveValue("17:00");
  await dialog.getByLabel("To", { exact: true }).fill("17:30");
  await dialog.getByRole("button", { name: "Add block" }).click();

  await expect(page.getByText("Write the outline planned for today at 16:00")).toBeVisible();
  await expect(dialog).toBeHidden();
  await expect(block(page, "Write the outline")).toHaveAccessibleName(
    "Write the outline, Study, 16:00 to 17:30, planned",
  );
  await expect(page.getByText("1h 30m planned, 8h 10m free")).toBeVisible();
  expect(await savedBlocks(person.id)).toEqual([
    { day: TODAY, name: "Write the outline", plan_start: 960, plan_end: 1050, area: "Study" },
  ]);

  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("Write the outline removed again")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Nothing planned yet" })).toBeVisible();
  expect(await savedBlocks(person.id)).toEqual([]);
});

test("adding a block stays in reach while the page scrolls", async ({ page }) => {
  await openToday(page, person);
  const add = page.getByRole("button", {
    name: isPhone(page) ? "Add" : "Add block",
    exact: true,
  });
  for (const top of [0, 100_000]) {
    await page.evaluate((y) => scrollTo(0, y), top);
    if (top) await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(200);
    await expect(add).toBeInViewport({ ratio: 1 });
  }
  await add.click();
  await expect(page.getByRole("dialog", { name: "Add to your day" })).toBeVisible();
});

test("the form says what is missing", async ({ page }) => {
  await openToday(page, person);
  const dialog = await openAdd(page);
  await dialog.getByRole("button", { name: "Add block" }).click();
  await expect(dialog.getByText("Give it a name.")).toBeVisible();
  await expect(dialog.getByLabel("What")).toBeFocused();
  await dialog.getByLabel("What").fill("Read");
  await dialog.getByLabel("To", { exact: true }).fill("10:00");
  await dialog.getByRole("button", { name: "Add block" }).click();
  await expect(dialog.getByText("The end needs to be after the start.")).toBeVisible();
  await expect(dialog.getByLabel("To", { exact: true })).toBeFocused();
  await dialog.getByLabel("From").fill("");
  await dialog.getByLabel("Day").fill("");
  await dialog.getByRole("button", { name: "Add block" }).click();
  await expect(dialog.getByText("Pick a day.")).toBeVisible();
  await expect(dialog.getByText("Fill in both times, such as 09:30.")).toBeVisible();
  expect(await savedBlocks(person.id)).toEqual([]);
});

test("a block can be changed, deleted and brought back", async ({ page }) => {
  await planBlocks(person.id, [thesis]);
  await openToday(page, person);
  await block(page, "Thesis").click();
  const dialog = page.getByRole("dialog", { name: "Block details" });
  await dialog.getByLabel("Name").fill("Thesis chapter");
  await dialog.getByLabel("Area").selectOption("No label");
  await dialog.getByLabel("Planned from").fill("20:00");
  await expect(dialog.getByLabel("to", { exact: true })).toHaveValue("22:00");
  await dialog.getByLabel("to", { exact: true }).fill("24:00");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Changes saved")).toBeVisible();
  await expect(block(page, "Thesis chapter")).toHaveAccessibleName(
    "Thesis chapter, 20:00 to 24:00, planned",
  );
  await expect(block(page, "Thesis chapter")).toBeFocused();
  expect(await savedBlocks(person.id)).toEqual([
    { day: TODAY, name: "Thesis chapter", plan_start: 1200, plan_end: 1440, area: null },
  ]);

  await page.keyboard.press("Control+z");
  await expect(page.getByText("Changed back")).toBeVisible();
  expect(await savedBlocks(person.id)).toEqual([thesis]);

  await block(page, "Thesis").click();
  await dialog.getByRole("button", { name: "Delete block" }).click();
  await expect(page.getByText("Thesis deleted")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  expect(await savedBlocks(person.id)).toEqual([]);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("Thesis is back")).toBeVisible();
  await expect(block(page, "Thesis")).toBeVisible();
  expect(await savedBlocks(person.id)).toEqual([thesis]);
});

test("other days have their own plans", async ({ page }) => {
  await planBlocks(person.id, [thesis, { ...thesis, day: TOMORROW, name: "Dentist" }]);
  await openToday(page, person);
  await page.getByRole("link", { name: "Next day" }).click();
  await expect(block(page, "Dentist")).toBeVisible();
  await expect(block(page, "Thesis")).toBeHidden();
  await expect(page.getByRole("region", { name: "Time left today" })).toBeHidden();

  const dialog = await openAdd(page);
  await expect(dialog.getByLabel("Day")).toHaveValue(TOMORROW);
  await expect(dialog.getByLabel("From")).toHaveValue("08:00");
  await dialog.getByLabel("What").fill("Walk");
  await dialog.getByRole("button", { name: "Add block" }).click();
  await expect(page.getByText("Walk planned for tomorrow at 08:00")).toBeVisible();

  await page.reload();
  await expect(block(page, "Walk")).toBeVisible();
  await page.goBack();
  await expect(block(page, "Thesis")).toBeVisible();
  await page.goForward();
  await expect(block(page, "Dentist")).toBeVisible();
  await page.getByRole("main").getByRole("link", { name: "Today", exact: true }).click();
  await expect(block(page, "Thesis")).toBeVisible();
  await expect(page).toHaveURL(/\/today$/);
});

test("today opens at the present moment and follows the clock", async ({ page }) => {
  await planBlocks(person.id, [{ ...thesis, plan_start: 870, plan_end: 930 }]);
  await openToday(page, person);
  await expect(page.locator("[data-now]")).toBeInViewport();
  await expect(block(page, "Thesis")).toBeInViewport();
  await expect(page.getByText("1h planned, 8h 40m free")).toBeVisible();
  await setClock(page, "14:45");
  await expect(page.getByText("9h 15m left today")).toBeVisible();
  await expect(page.getByText("45m planned, 8h 30m free")).toBeVisible();
  await setClock(page, "22:05");
  await expect(page.getByText("1h 55m left today")).toBeVisible();
});

test("the timeline shows all 24 hours, and other days open in the morning", async ({
  page,
}) => {
  await planBlocks(person.id, [
    { ...thesis, plan_start: 0, plan_end: 30 },
    { ...thesis, day: TOMORROW, name: "Dentist", plan_start: 540, plan_end: 600 },
  ]);
  await openToday(page, person);
  const hours = sheet(page).locator(".hf-hour");
  await expect(hours).toHaveCount(25);
  await expect(hours.first()).toHaveText("00:00");
  await expect(hours.last()).toHaveText("24:00");
  await expect(block(page, "Thesis")).toHaveCount(1);

  await page.getByRole("link", { name: "Next day" }).click();
  await expect(hours).toHaveCount(25);
  await expect(hours.filter({ hasText: "08:00" })).toBeInViewport();
  await expect(hours.first()).not.toBeInViewport();
  await expect(block(page, "Dentist")).toBeInViewport();
  // Still in reach from there, to go on to the next day.
  await expect(page.getByRole("link", { name: "Next day" })).toBeInViewport({ ratio: 1 });
});

test("blocks at the same time sit side by side", async ({ page }) => {
  await planBlocks(person.id, [
    { ...thesis, plan_start: 840, plan_end: 960 },
    { ...thesis, name: "Laundry", plan_start: 900, plan_end: 930 },
  ]);
  await openToday(page, person);
  const first = (await block(page, "Thesis").boundingBox())!;
  const second = (await block(page, "Laundry").boundingBox())!;
  expect(first.x + first.width).toBeLessThanOrEqual(second.x);
});

test("a click on free time does nothing", async ({ page }) => {
  await openToday(page, person);
  // 18:00 is six hours, so 480 pixels, above the end of the day.
  const lane = sheet(page).locator("[data-lane]");
  const box = (await lane.boundingBox())!;
  const position = { x: box.width - 10, y: box.height - 480 };
  await lane.click({ position });
  await page.evaluate(() => new Promise((done) => setTimeout(done, 300)));
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("a block can be dragged to another time", async ({ page }) => {
  test.skip(isPhone(page), "Dragging is for a mouse or pen");
  await planBlocks(person.id, [{ ...thesis, plan_start: 870, plan_end: 930 }]);
  await openToday(page, person);
  const drag = async (by: number) => {
    const box = (await block(page, "Thesis").boundingBox())!;
    await page.mouse.move(box.x + 200, box.y + 20);
    await page.mouse.down();
    await page.mouse.move(box.x + 200, box.y + 20 + by / 2);
    await page.mouse.move(box.x + 200, box.y + 20 + by);
  };

  await drag(82);
  await page.mouse.up();
  await expect(page.getByText("Thesis moved to 15:30")).toBeVisible();
  await expect(page.getByRole("dialog")).toBeHidden();
  expect(await savedBlocks(person.id)).toMatchObject([{ plan_start: 930, plan_end: 990 }]);
  await page.keyboard.press("Control+z");
  await expect(page.getByText("Thesis moved back")).toBeVisible();
  expect(await savedBlocks(person.id)).toMatchObject([{ plan_start: 870, plan_end: 930 }]);

  await drag(80);
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(block(page, "Thesis")).toHaveAccessibleName(/14:30 to 15:30/);

  await page.route("**/rpc/save_day", (route) => route.abort());
  await drag(80);
  await page.mouse.up();
  await expect(page.getByText(/not saved\. Nothing was changed\./)).toBeVisible();
  await expect(block(page, "Thesis")).toHaveAccessibleName(/14:30 to 15:30/);
});

test("nothing typed is lost when saving fails", async ({ page }) => {
  await openToday(page, person);
  const dialog = await openAdd(page);
  await dialog.getByLabel("What").fill("Read");
  // The block arrives, but the answer gets lost on the way back.
  await page.route("**/rpc/save_day", async (route) => {
    if (route.request().method() === "POST") await route.fetch();
    await route.abort();
  });
  await dialog.getByRole("button", { name: "Add block" }).click();
  await expect(dialog.getByText("What you entered is still here.")).toBeVisible();
  await expect(dialog.getByLabel("What")).toHaveValue("Read");
  await page.unroute("**/rpc/save_day");
  await dialog.getByLabel("What").fill("Read a chapter");
  await dialog.getByRole("button", { name: "Add block" }).click();
  await expect(block(page, "Read a chapter")).toBeVisible();
  expect(await savedBlocks(person.id)).toMatchObject([{ name: "Read a chapter" }]);
});

test("a day that does not load offers another try", async ({ page }) => {
  await planBlocks(person.id, [thesis]);
  await page.route("**/rest/v1/blocks**", (route) =>
    route.fulfill({ status: 400, json: {} }),
  );
  await setClock(page, "14:20");
  await signIn(page, person.email);
  await expect(
    page.getByRole("heading", { name: "We could not load this day" }),
  ).toBeVisible();
  await page.unroute("**/rest/v1/blocks**");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(block(page, "Thesis")).toBeVisible();
});

test("changes on two devices do not overwrite each other", async ({ page, browser }) => {
  await planBlocks(person.id, [thesis]);
  await openToday(page, person);
  const other = await (await browser.newContext({ timezoneId: "Asia/Dhaka" })).newPage();
  await openToday(other, person);

  // Both have the form open, so neither has seen the other's change.
  for (const on of [page, other]) await block(on, "Thesis").click();
  const edit = async (on: Page, label: string, value: string) => {
    await on.getByRole("dialog").getByLabel(label, { exact: true }).fill(value);
    await on.getByRole("button", { name: "Save changes" }).click();
    await expect(on.getByText("Changes saved")).toBeVisible();
  };
  await edit(page, "Name", "Thesis draft");
  await edit(other, "Planned from", "17:00");
  expect(await savedBlocks(person.id)).toMatchObject([
    { name: "Thesis draft", plan_start: 1020, plan_end: 1140 },
  ]);

  await expect(block(page, "Thesis draft")).toHaveAccessibleName(/17:00 to 19:00/);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText(/has changed since, so it was left as it is/)).toBeVisible();

  await block(page, "Thesis draft").click();
  await block(other, "Thesis draft").click();
  await other.getByRole("button", { name: "Delete block" }).click();
  await expect(other.getByText("Thesis draft deleted")).toBeVisible();
  await page.getByRole("dialog").getByLabel("Name").fill("Too late");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("This was deleted on another device.")).toBeVisible();
  expect(await savedRecordings(person.id)).toEqual([]);
});

test("a block keeps the name of an area that was removed", async ({ page }) => {
  await planBlocks(person.id, [thesis]);
  await openToday(page, person);
  await page.getByRole("link", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Remove Study" }).click();
  await expect(page.getByText("Study removed.")).toBeVisible();
  await page
    .getByRole("navigation")
    .getByRole("link", { name: "Today" })
    .filter({ visible: true })
    .click();
  await expect(block(page, "Thesis")).toHaveAccessibleName(/Thesis, Study/);
  await block(page, "Thesis").click();
  await expect(page.getByLabel("Area").locator("option:checked")).toHaveText("Study");
  await page.getByRole("button", { name: "Cancel" }).click();
  await (await openAdd(page)).getByLabel("Area").waitFor();
  await expect(page.getByLabel("Area").getByRole("option", { name: "Study" })).toHaveCount(0);
});
