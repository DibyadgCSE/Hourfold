import { expect, test, type Page } from "@playwright/test";
import { at, openToday, TODAY, YESTERDAY } from "./day";
import { addProjects, createPerson, planBlocks } from "./people";

test.use({ timezoneId: "Asia/Dhaka" });

let person: { id: string; email: string };
test.beforeEach(async () => {
  person = await createPerson();
});

const finding = (page: Page) => page.getByRole("heading", { level: 1 });
const main = (page: Page) => page.getByRole("main");
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

async function openReports(page: Page, query = "") {
  await openToday(page, person);
  await page.goto(`/reports${query}`);
}

test("a day compares the plan with what happened", async ({ page }) => {
  await addProjects(person.id, [{ name: "Thesis" }]);
  await planBlocks(person.id, [
    { day: TODAY, name: "Write", project: "Thesis", plan_start: 540, plan_end: 600, recorded: [[at("09:00"), at("10:20")]] },
    { day: TODAY, name: "Run", area: "Health", plan_start: 620, plan_end: 680, recorded: [[at("10:20"), at("10:50")]] },
    { day: TODAY, name: "Call", recorded: [[at("11:00"), at("11:30")]] },
  ]);
  await openReports(page);
  await expect(finding(page)).toHaveText(
    "Thesis took 20m more than you planned, and Health got 30m less",
  );
  await expect(main(page)).toContainText("Planned so far2h");
  await expect(main(page)).toContainText("Recorded2h 20m");
  await expect(main(page)).toContainText("Plan done75%1h 30m of 2h planned");
  await expect(main(page)).toContainText("Unplanned30mpart of recorded");
  await expect(main(page).getByText("20m more", { exact: true })).toHaveCount(2);
  await expect(main(page)).toContainText("Planned 1h, did 1h 20m");
  await expect(main(page)).toContainText("Not in your plan");
  await expect(page.getByRole("list", { name: "Did" }).getByRole("listitem")).toHaveText([
    /Write, 09:00–10:20/,
    /Run, 10:20–10:50/,
    /Call, 11:00–11:30/,
  ]);
  await expect(button(page, "Next day")).toHaveAttribute("aria-disabled", "true");
});

test("a week leads to its days, and back", async ({ page }) => {
  // Fixed days, because today can be the first day of its week.
  const [tuesday, wednesday] = ["2026-12-01", "2026-12-02"] as const;
  await planBlocks(person.id, [
    { day: tuesday, name: "Read", area: "Study", recorded: [[at("09:00", tuesday), at("11:00", tuesday)]] },
    { day: wednesday, name: "Read", area: "Study", recorded: [[at("09:00", wednesday), at("10:00", wednesday)]] },
  ]);
  await openReports(page, `?day=${wednesday}`);
  await expect(main(page)).toContainText("Recorded1h");
  await button(page, "Week").click();
  await expect(page).toHaveURL(new RegExp(`/reports\\?view=week&day=${wednesday}$`));
  await expect(main(page)).toContainText("30 Nov – 6 Dec");
  await expect(main(page)).toContainText("Recorded3h");
  await expect(finding(page)).toHaveText("Most of your time went to Study");
  await page.getByRole("button", { name: "Tue 2:00, 1 Dec, 2h recorded, 0m planned" }).click();
  await expect(page).toHaveURL(new RegExp(`/reports\\?day=${tuesday}$`));
  await expect(finding(page)).toBeFocused();
  await expect(main(page)).toContainText("Recorded2h");
  await button(page, "Next day").click();
  await expect(page).toHaveURL(new RegExp(`/reports\\?day=${wednesday}$`));
  await expect(main(page)).toContainText("Recorded1h");
  await page.goBack();
  await expect(main(page)).toContainText("Recorded2h");
});

test("the week that is going on is the last one", async ({ page }) => {
  await openReports(page, "?view=week");
  await expect(main(page)).toContainText("This week, ");
  await expect(button(page, "Next week")).toHaveAttribute("aria-disabled", "true");
  await button(page, "Previous week").click();
  await expect(main(page)).toContainText("Last week, ");
  await button(page, "Next week").click();
  await expect(main(page)).toContainText("This week, ");
  await expect(button(page, "Next week")).toBeFocused();
});

test("fill in leads to the day with open time", async ({ page }) => {
  await planBlocks(person.id, [
    { day: YESTERDAY, name: "Read", plan_start: 540, plan_end: 600 },
  ]);
  await openReports(page, `?day=${YESTERDAY}`);
  await expect(finding(page)).toHaveText("Nothing recorded yet");
  await page.getByRole("link", { name: "Fill in" }).click();
  await expect(page).toHaveURL(new RegExp(`/today\\?day=${YESTERDAY}$`));
});

test("an empty day and a day that has not come", async ({ page }) => {
  await openReports(page, "?day=2020-02-03");
  await expect(main(page)).toContainText("No time here yet");
  await page.goto("/reports?day=2050-01-01");
  await expect(button(page, "Next day")).toHaveAttribute("aria-disabled", "true");
  await expect(main(page)).toContainText("Today, ");
});

test("a report that does not load can be tried again", async ({ page }) => {
  await openToday(page, person);
  await page.route("**/rest/v1/blocks*", (route) => route.fulfill({ status: 400, json: {} }));
  await page.goto("/reports?day=2020-02-03");
  await expect(main(page)).toContainText("your report");
  await page.unroute("**/rest/v1/blocks*");
  await page.getByRole("button", { name: /try again/i }).click();
  await expect(main(page)).toContainText("No time here yet");
});
