import { expect, test, type Page } from "@playwright/test";
import { shortDay } from "../../lib/dates";
import {
  at,
  block,
  isPhone,
  openAdd,
  openToday,
  setClock,
  sheet,
  timer,
  TODAY,
  TOMORROW,
  YESTERDAY,
} from "./day";
import { createPerson, planBlocks, savedBlocks, savedRecordings } from "./people";

test.use({ timezoneId: "Asia/Dhaka" });

let person: { id: string; email: string };
test.beforeEach(async () => {
  person = await createPerson();
});

const undo = (page: Page) => page.getByRole("button", { name: "Undo" }).click();
const goTo = (page: Page, name: string) =>
  page.getByRole("navigation").getByRole("link", { name }).filter({ visible: true }).click();

async function startNew(page: Page, name: string) {
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("What").fill(name);
  await dialog.getByRole("button", { name: "Start recording" }).click();
  await expect(page.getByText(`Recording ${name}`, { exact: true })).toBeVisible();
}

const reading = {
  day: TODAY,
  name: "Read",
  plan_start: 840,
  plan_end: 900,
  area: "Study",
};

test("a planned block can be started, switched and stopped", async ({ page }) => {
  await planBlocks(person.id, [reading]);
  await openToday(page, person);
  await expect(timer(page)).toBeHidden();
  await block(page, "Read").click();
  await page.getByRole("button", { name: "Start now" }).click();
  await expect(page.getByText("Recording Read", { exact: true })).toBeVisible();
  await expect(timer(page).getByText("0:00:00")).toBeVisible();
  await expect(block(page, "Read")).toHaveAccessibleName(
    "Read, Study, 14:00 to 15:00, recording",
  );

  // In reach where Today opens, without scrolling up.
  await page.reload();
  await expect(page.locator("[data-now]")).toBeInViewport();
  await expect(timer(page).getByRole("button", { name: "Stop" })).toBeInViewport({ ratio: 1 });

  await setClock(page, "14:50:05");
  await expect(timer(page).getByText("0:30:05")).toBeVisible();
  // It goes on after a reload and shows on every page.
  await page.reload();
  await expect(timer(page).getByText("0:30:05")).toBeVisible();
  await goTo(page, "Projects");
  await expect(timer(page).getByText("0:30:05")).toBeVisible();

  await timer(page).getByRole("button", { name: "Switch" }).click();
  await expect(page.getByRole("dialog", { name: "Switch to" })).toBeVisible();
  await startNew(page, "Phone call");
  await expect(timer(page).getByText("Phone call")).toBeVisible();
  expect(await savedRecordings(person.id)).toEqual([
    "Read 14:20:00-14:50:05",
    "Phone call 14:50:05-now",
  ]);

  await undo(page);
  await expect(timer(page).getByText("Read")).toBeVisible();
  await expect(page.getByText("Phone call is not recorded any more")).toBeVisible();
  expect(await savedRecordings(person.id)).toEqual(["Read 14:20:00-now"]);

  await timer(page).getByRole("button", { name: "Stop" }).click();
  await expect(page.getByText("Stopped Read at 30m")).toBeVisible();
  await expect(timer(page)).toBeHidden();
  expect(await savedRecordings(person.id)).toEqual(["Read 14:20:00-14:50:05"]);
  await page.keyboard.press("Control+z");
  await expect(timer(page)).toBeVisible();
});

test("a plan that is over asks what happened", async ({ page }) => {
  await planBlocks(person.id, [
    { ...reading, plan_start: 540, plan_end: 600 },
    { ...reading, name: "Walk", plan_start: 600, plan_end: 660 },
    { ...reading, name: "Mail", plan_start: 660, plan_end: 720 },
  ]);
  await openToday(page, person);
  await page.getByRole("button", { name: "Did it, Read" }).click();
  await expect(page.getByText("Recorded 1h on Read")).toBeVisible();
  await expect(block(page, "Read")).toHaveAccessibleName(/done, 1h$/);
  await undo(page);
  await expect(page.getByRole("button", { name: "Did it, Read" })).toBeVisible();
  await page.getByRole("button", { name: "Did it, Read" }).click();

  await page.getByRole("button", { name: "Skipped, Walk" }).click();
  await expect(page.getByText("Walk marked as skipped")).toBeVisible();
  await expect(block(page, "Walk")).toHaveAccessibleName(/skipped$/);

  await page.getByRole("button", { name: "Change times, Mail" }).click();
  const dialog = page.getByRole("dialog", { name: "Block details" });
  await expect(dialog.getByLabel("Did from")).toHaveValue("11:00");
  await dialog.getByLabel("Did from").fill("11:05");
  await dialog.getByLabel("to", { exact: true }).last().fill("12:20");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(block(page, "Mail").first()).toHaveAccessibleName(/done, 1h 15m, 15m over$/);
  // Walk was skipped, and the extra time on Mail does not make up for it.
  await expect(page.getByText("2 of 3 blocks done")).toBeVisible();
  const meters = page.getByRole("region", { name: "Planned and done" });
  await expect(meters).toContainText("3h plannedof the 24h day");
  await expect(meters).toContainText("2h done66% of your plan");
  expect(await savedRecordings(person.id)).toEqual([
    "Read 09:00:00-10:00:00",
    "Mail 11:05:00-12:20:00",
  ]);
});

test("a short plan that is over can be answered in one press", async ({ page }) => {
  await planBlocks(person.id, [
    { ...reading, plan_start: 540, plan_end: 570 },
    { ...reading, name: "Walk", plan_start: 960, plan_end: 990 },
  ]);
  await openToday(page, person);
  const meters = page.getByRole("region", { name: "Planned and done" });
  await expect(meters).toContainText("0m done0% of your plan");
  await expect(page.getByRole("button", { name: "Did it, Walk" })).toBeHidden();
  await page.getByRole("button", { name: "Did it, Read" }).click();
  await expect(block(page, "Read")).toHaveAccessibleName(/done, 30m$/);
  await expect(meters).toContainText("30m done50% of your plan");
  await page.getByRole("link", { name: "Next day" }).click();
  await expect(meters).toBeHidden();
});

test("gaps can be filled in or left blank", async ({ page }) => {
  await planBlocks(person.id, [
    { day: TODAY, name: "Read", recorded: [[at("09:00"), at("10:00")]] },
    { day: TODAY, name: "Lunch", recorded: [[at("12:00"), at("13:00")]] },
  ]);
  await openToday(page, person);
  await sheet(page).getByRole("button", { name: /^2h not recorded/ }).click();
  const dialog = page.getByRole("dialog", { name: "What were you doing?" });
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog.getByText("Give it a name, or leave it blank.")).toBeVisible();
  await dialog.getByLabel("What").fill("Cleaning");
  await dialog.getByLabel("To", { exact: true }).fill("11:30");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Recorded 1h 30m on Cleaning")).toBeVisible();
  await expect(block(page, "Cleaning")).toHaveAccessibleName(
    "Cleaning, Unplanned, 10:00 to 11:30, done, 1h 30m",
  );

  await sheet(page).getByRole("button", { name: /^1h 20m not recorded/ }).click();
  await dialog.getByRole("button", { name: "Leave blank" }).click();
  await expect(page.getByText("Left blank", { exact: true })).toBeVisible();
  await expect(sheet(page).getByRole("button", { name: /^1h 20m not/ })).toBeHidden();
  await undo(page);
  await expect(sheet(page).getByRole("button", { name: /^1h 20m not/ })).toBeVisible();
  if (!isPhone(page)) {
    await expect(page.getByRole("heading", { name: "To fill in" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Fill in 13:00 to 14:20" })).toBeVisible();
  }
});

test("a gap inside a plan stays clear of the words of the plan", async ({ page }) => {
  const plan = (name: string, from: number, to: number, recorded: [string, string][]) => ({
    day: TODAY,
    name,
    area: "Study",
    plan_start: from * 60,
    plan_end: to * 60,
    recorded: recorded.map(([a, b]): [string, string] => [at(a), at(b)]),
  });
  await planBlocks(person.id, [
    { day: TODAY, name: "Walk", recorded: [[at("06:00"), at("07:00")]] },
    // Done in its second half, so there is room for the gap below the words.
    plan("Comparison", 7, 9, [["08:00", "09:00"]]),
    // Done only at the start, with little room below the words.
    plan("Read the whole long chapter about history", 9, 9.75, [["09:00", "09:20"]]),
    // Done at another time, with a single line of words.
    plan("Mail to everyone in the study group", 10, 10.5, [["12:00", "12:30"]]),
    plan("Call", 9.75, 10, [["09:45", "10:00"]]),
    { day: TODAY, name: "Lunch", recorded: [[at("10:30"), at("12:00")]] },
    { day: TODAY, name: "Cleaning", recorded: [[at("12:30"), at("14:20")]] },
  ]);
  await openToday(page, person);
  await expect(sheet(page).getByText("Fill in", { exact: true })).toHaveCount(3);

  const overlaps = await sheet(page).evaluate((element) => {
    const texts: { text: string; rect: DOMRect }[] = [];
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const parent = node.parentElement!;
      if (!node.textContent!.trim() || !parent.closest("[data-lane]")) continue;
      if (parent.closest(".visually-hidden, .hf-now")) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const { left, right, top, bottom } = range.getBoundingClientRect();
      // What an ellipsis cuts off is not visible.
      const cut = parent.getBoundingClientRect();
      const width = Math.min(right, cut.right) - left;
      texts.push({
        text: node.textContent!,
        rect: new DOMRect(left, top, width, bottom - top),
      });
    }
    return texts.flatMap((a, i) =>
      texts
        .slice(i + 1)
        .filter(
          (b) =>
            Math.min(a.rect.right, b.rect.right) - Math.max(a.rect.left, b.rect.left) > 1 &&
            Math.min(a.rect.bottom, b.rect.bottom) - Math.max(a.rect.top, b.rect.top) > 2,
        )
        .map((b) => `${a.text} / ${b.text}`),
    );
  });
  expect(overlaps).toEqual([]);

  // The plan opens from its words, and the gap from its own.
  await block(page, "Comparison").click({ position: { x: 30, y: 15 } });
  await expect(page.getByRole("dialog", { name: "Block details" })).toBeVisible();
  await page.keyboard.press("Escape");
  await sheet(page).getByRole("button", { name: /30m not recorded from 10:00/ }).click();
  await expect(page.getByRole("dialog", { name: "What were you doing?" })).toBeVisible();
});

test("time that was already spent can be added", async ({ page }) => {
  await openToday(page, person);
  const dialog = await openAdd(page);
  await dialog.getByLabel("What").fill("Repair the bike");
  await dialog.getByRole("button", { name: "Already did" }).click();
  await expect(dialog.getByLabel("What")).toHaveValue("Repair the bike");
  await expect(dialog.getByLabel("From")).toHaveValue("13:50");
  await dialog.getByLabel("To", { exact: true }).fill("15:00");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog.getByText("15:00 today has not happened yet.")).toBeVisible();
  await dialog.getByLabel("From").fill("13:00");
  await dialog.getByLabel("To", { exact: true }).fill("14:00");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Recorded 1h on Repair the bike")).toBeVisible();
  expect(await savedRecordings(person.id)).toEqual(["Repair the bike 13:00:00-14:00:00"]);
});

test("recorded times can be corrected", async ({ page }) => {
  await planBlocks(person.id, [
    { ...reading, plan_start: 540, plan_end: 600, recorded: [[at("09:00:40"), at("09:30:20")]] },
  ]);
  await openToday(page, person);
  await block(page, "Read").click();
  const dialog = page.getByRole("dialog", { name: "Block details" });
  await dialog.getByLabel("to", { exact: true }).last().fill("09:45");
  await dialog.getByRole("button", { name: "Add another stretch" }).click();
  await dialog.getByLabel("Did from").last().fill("10:00");
  await dialog.getByLabel("to", { exact: true }).last().fill("10:20");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Changes saved")).toBeVisible();
  // The seconds of a time that was not touched stay.
  expect(await savedRecordings(person.id)).toEqual([
    "Read 09:00:40-09:45:00",
    "Read 10:00:00-10:20:00",
  ]);

  await block(page, "Read").first().click();
  await dialog.getByRole("button", { name: /^Remove time 1/ }).click();
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(dialog).toBeHidden();
  expect(await savedRecordings(person.id)).toEqual(["Read 10:00:00-10:20:00"]);
  await undo(page);
  await expect(page.getByText("Changed back")).toBeVisible();
  expect(await savedRecordings(person.id)).toHaveLength(2);
});

test("time on a day that is still to come is refused by name", async ({ page }) => {
  await planBlocks(person.id, [{ ...reading, plan_start: 780, plan_end: 790 }]);
  await openToday(page, person);
  await block(page, "Read").click();
  const dialog = page.getByRole("dialog", { name: "Block details" });
  await dialog.getByLabel("Did from").fill("01:00");
  await dialog.getByLabel("to", { exact: true }).last().fill("01:10");
  await dialog.getByLabel("Day").fill(TOMORROW);
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(
    dialog.getByText(`01:10 on ${shortDay(TOMORROW)} has not happened yet.`),
  ).toBeVisible();
  await dialog.getByLabel("Day").fill(TODAY);
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Changes saved")).toBeVisible();
  expect(await savedRecordings(person.id)).toEqual(["Read 01:00:00-01:10:00"]);
});

test.describe("on a device that uses AM and PM", () => {
  test.use({ locale: "en-US" });

  test("times are typed and shown on the 24-hour clock", async ({ page }) => {
    await openToday(page, person);
    const dialog = await openAdd(page);
    await dialog.getByLabel("What").fill("Read");
    const from = dialog.getByLabel("From");
    const to = dialog.getByLabel("To", { exact: true });
    await from.focus();
    await page.keyboard.type("2230");
    await to.focus();
    await expect(from).toHaveValue("22:30");
    await page.keyboard.type("2500");
    await from.focus();
    // What cannot be a time stays there to be corrected.
    await expect(to).toHaveValue("25:00");
    await dialog.getByRole("button", { name: "Add block" }).click();
    await expect(dialog.getByText("Fill in both times, such as 09:30.")).toBeVisible();
    await expect(to).toBeFocused();
    // The ":" stays, whatever is deleted.
    await page.keyboard.press("End");
    for (const left of ["25:0", "25:", "2:", ":", ":"]) {
      await page.keyboard.press("Backspace");
      await expect(to).toHaveValue(left);
    }
    await page.keyboard.type("2315");
    await expect(to).toHaveValue("23:15");
    // Changes one digit of the hour, and the cursor stays there.
    await page.keyboard.press("Home");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Delete");
    await expect(to).toHaveValue("2:15");
    await page.keyboard.type("2");
    await expect(to).toHaveValue("22:15");
    await to.selectText();
    await page.keyboard.press("Delete");
    await expect(to).toHaveValue(":");
    await page.keyboard.type("24");
    await expect(to).toHaveValue("24:");
    await page.keyboard.press("Enter");
    await expect(block(page, "Read")).toHaveAccessibleName("Read, 22:30 to 24:00, planned");
  });
});

test("a late evening shows on both days", async ({ page }) => {
  await planBlocks(person.id, [
    { day: YESTERDAY, name: "Film", recorded: [[at("23:00", YESTERDAY), at("00:45")]] },
  ]);
  await openToday(page, person);
  await expect(block(page, "Film")).toHaveAccessibleName(/00:00 to 00:45, done, 45m$/);
  await page.getByRole("link", { name: "Previous day" }).click();
  await expect(block(page, "Film")).toHaveAccessibleName(
    `Film, Unplanned, 23:00 to 00:45 on ${shortDay(TODAY).slice(4)}, done, 1h 45m`,
  );
  await block(page, "Film").click();
  await page.getByRole("dialog").getByLabel("to", { exact: true }).fill("00:30");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Changes saved")).toBeVisible();
  expect(await savedRecordings(person.id)).toEqual(["Film 23:00:00-00:30:00"]);
});

test("a timer from yesterday needs its real end first", async ({ page }) => {
  await planBlocks(person.id, [
    { day: YESTERDAY, name: "Read", recorded: [[at("21:30", YESTERDAY), null]] },
    { ...reading, name: "Walk" },
  ]);
  await openToday(page, person, "09:00");
  await block(page, "Walk").click();
  await page.getByRole("button", { name: "Start now" }).click();
  const dialog = page.getByRole("dialog", { name: "When did you stop?" });
  await expect(dialog.getByText(/Read has been recording since .*21:30\./)).toBeVisible();
  await expect(dialog.getByLabel("Ended at")).toHaveValue("22:30");
  await dialog.getByLabel("Ended at").fill("10:00");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog.getByText("10:00 today has not happened yet.")).toBeVisible();
  await dialog.getByLabel("Ended at").fill("22:15");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(timer(page).getByText("Walk")).toBeVisible();
  await expect
    .poll(() => savedRecordings(person.id))
    .toEqual(["Read 21:30:00-22:15:00", "Walk 09:00:00-now"]);
});

test("Stop works without a connection", async ({ page, context }) => {
  await planBlocks(person.id, [{ ...reading, recorded: [[at("14:00"), null]] }]);
  await openToday(page, person);
  await expect(timer(page)).toBeVisible();
  await context.setOffline(true);
  await expect(page.getByText("Your timer is still counting.")).toBeVisible();
  await timer(page).getByRole("button", { name: "Stop" }).click();
  await expect(
    page.getByText("Read stopped at 14:20. We will save that when you are back."),
  ).toBeVisible();
  await expect(timer(page)).toBeHidden();
  expect(await savedRecordings(person.id)).toEqual(["Read 14:00:00-now"]);

  await setClock(page, "14:40");
  await context.setOffline(false);
  await expect(
    page.getByText("You are back online. Read stopped at 14:20, now saved."),
  ).toBeVisible();
  expect(await savedRecordings(person.id)).toEqual(["Read 14:00:00-14:20:00"]);
  await expect(timer(page)).toBeHidden();
});

test("a Start that does not save is taken back", async ({ page }) => {
  await planBlocks(person.id, [reading]);
  await openToday(page, person);
  await page.route("**/rpc/save_day", (route) => route.abort());
  await block(page, "Read").click();
  await page.getByRole("button", { name: "Start now" }).click();
  await expect(page.getByText(/not saved\. Nothing was changed\./)).toBeVisible();
  await expect(timer(page)).toBeHidden();
});

test("changes show up on another device by themselves", async ({ page, browser }) => {
  const other = await (await browser.newContext({ timezoneId: "Asia/Dhaka" })).newPage();
  await openToday(page, person);
  await openToday(other, person);

  let dialog = await openAdd(page);
  await dialog.getByLabel("What").fill("Read");
  await dialog.getByRole("button", { name: "Add block" }).click();
  await expect(block(other, "Read")).toBeVisible();

  dialog = await openAdd(page);
  await dialog.getByRole("button", { name: "Start now" }).click();
  await startNew(page, "Phone call");
  await expect(timer(other).getByText("Phone call")).toBeVisible();
  await timer(other).getByRole("button", { name: "Stop" }).click();
  await expect(timer(page)).toBeHidden();

  await block(other, "Read").click();
  await other.getByRole("button", { name: "Delete block" }).click();
  await expect(block(page, "Read")).toBeHidden();
  expect(await savedBlocks(person.id)).toMatchObject([{ name: "Phone call" }]);
});

test("a device with a wrong clock still counts right", async ({ page }) => {
  await planBlocks(person.id, [{ ...reading, recorded: [[at("14:00"), null]] }]);
  await openToday(page, person);
  // The device now runs 20 minutes fast, and the server knows better.
  await page.clock.setFixedTime(new Date(at("14:40")));
  await page.reload();
  await expect(timer(page).getByText("0:20:00")).toBeVisible();
});
