import { expect, test } from "@playwright/test";
import { at, block, openAdd, openToday, setClock, sheet, TODAY, TOMORROW, YESTERDAY } from "./day";
import { createPerson, planBlocks, savedBlocks, savedRecordings } from "./people";

test.use({ timezoneId: "Asia/Dhaka" });

let person: { id: string; email: string };

/** "22 Dec" */
const words = (day: string) =>
  `${Number(day.slice(8))} ${new Date(`${day}T00:00:00Z`)
    .toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" })
    .slice(0, 3)}`;

const film = { name: "Film", plan_start: 1290, plan_end: 1500 };

test.beforeEach(async () => {
  person = await createPerson();
});

test("a plan can end on the next day, and shows on both", async ({ page }) => {
  await openToday(page, person);
  const dialog = await openAdd(page);
  await dialog.getByLabel("What").fill("Film");
  await dialog.getByLabel("From").fill("21:30");
  await expect(dialog.getByText("Ends the next day")).toBeHidden();
  await dialog.getByLabel("To", { exact: true }).fill("01:00");
  await expect(dialog.getByText(/^Ends the next day, /)).toContainText(words(TOMORROW));
  await dialog.getByRole("button", { name: "Add block" }).click();
  await expect(dialog).toBeHidden();
  expect(await savedBlocks(person.id)).toEqual([{ day: TODAY, area: null, ...film }]);

  await expect(block(page, "Film")).toHaveAccessibleName(
    `Film, 21:30 to 01:00 on ${words(TOMORROW)}, planned`,
  );
  await expect(page.getByText("2h 30m planned", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Next day" }).click();
  await expect(block(page, "Film")).toHaveAccessibleName(
    `Film, 21:30 on ${words(TODAY)} to 01:00, planned`,
  );
  await expect(page.getByText("1h planned", { exact: true })).toBeVisible();

  // The next day opens the same block, with all of its times.
  await block(page, "Film").click();
  const details = page.getByRole("dialog", { name: "Block details" });
  await expect(details.getByLabel("Day")).toHaveValue(TODAY);
  await expect(details.getByLabel("Planned from")).toHaveValue("21:30");
  await expect(details.getByLabel("to", { exact: true })).toHaveValue("01:00");
  await details.getByLabel("to", { exact: true }).fill("23:00");
  await details.getByRole("button", { name: "Save changes" }).click();
  await expect(block(page, "Film")).toBeHidden();
  expect(await savedBlocks(person.id)).toMatchObject([{ plan_end: 1380 }]);
});

test("the timeline goes on after midnight for as long as a task does", async ({ page }) => {
  await planBlocks(person.id, [
    { ...film, day: YESTERDAY },
    { day: TODAY, name: "Read", plan_start: 900, plan_end: 960 },
  ]);
  await openToday(page, person, "00:30");
  const hours = sheet(page).locator(".hf-hour");
  await expect(hours).toHaveCount(25);
  await page.getByRole("link", { name: "Previous day" }).click();
  await expect(hours).toHaveCount(26);
  await expect(hours.last()).toHaveText("01:00");
  await expect(hours.nth(24)).toContainText(words(TODAY));
  // 21:30 to 01:00 in one piece, with the present moment in it.
  const box = (await block(page, "Film").boundingBox())!;
  expect(Math.round(box.height)).toBeGreaterThan(270);
  await expect(sheet(page).locator("[data-now]")).toHaveText("00:30");
});

test("one answer after midnight records all of it", async ({ page }) => {
  await planBlocks(person.id, [{ ...film, day: YESTERDAY }]);
  await openToday(page, person, "00:50");
  await expect(block(page, "Film")).toHaveAccessibleName(/, planned$/);
  await setClock(page, "01:10");
  await page.reload();
  await expect(block(page, "Film")).toHaveAccessibleName(/, not recorded$/);
  await sheet(page).getByRole("button", { name: "Did it, Film" }).click();
  await expect(page.getByText("Recorded 3h 30m on Film")).toBeVisible();
  expect(await savedRecordings(person.id)).toEqual(["Film 21:30:00-01:00:00"]);
});

test("a stretch after midnight keeps its own day when it is changed", async ({ page }) => {
  await planBlocks(person.id, [
    {
      ...film,
      day: YESTERDAY,
      recorded: [
        [at("21:30", YESTERDAY), at("23:00", YESTERDAY)],
        [at("00:10"), at("00:40")],
      ],
    },
  ]);
  await openToday(page, person);
  await block(page, "Film").click();
  const dialog = page.getByRole("dialog", { name: "Block details" });
  await expect(dialog.getByText(/^On the next day, /)).toContainText(words(TODAY));
  await dialog.getByLabel("to", { exact: true }).last().fill("00:55");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(dialog).toBeHidden();
  expect(await savedRecordings(person.id)).toEqual([
    "Film 21:30:00-23:00:00",
    "Film 00:10:00-00:55:00",
  ]);
});

test("a plan from last evening can be started after midnight", async ({ page }) => {
  await planBlocks(person.id, [{ ...film, day: YESTERDAY }]);
  await openToday(page, person, "00:10");
  await block(page, "Film").click();
  await page.getByRole("button", { name: "Start now" }).click();
  await expect(page.getByText("Recording Film")).toBeVisible();
  expect(await savedRecordings(person.id)).toEqual(["Film 00:10:00-now"]);
});

test("dragging a plan over midnight keeps its length", async ({ page, isMobile }) => {
  test.skip(isMobile, "A finger scrolls the page.");
  await planBlocks(person.id, [{ ...film, day: TODAY }]);
  await openToday(page, person, "20:00");
  await block(page, "Film").scrollIntoViewIfNeeded();
  const box = (await block(page, "Film").boundingBox())!;
  await page.mouse.move(box.x + 100, box.y + 30);
  await page.mouse.down();
  // An hour is 80 pixels.
  await page.mouse.move(box.x + 100, box.y + 70, { steps: 4 });
  await page.mouse.up();
  await expect(page.getByText("Film moved to 22:00")).toBeVisible();
  expect(await savedBlocks(person.id)).toMatchObject([{ plan_start: 1320, plan_end: 1530 }]);
});
