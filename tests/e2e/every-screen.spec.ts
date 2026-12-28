import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { at, block, openAdd, openToday, sheet, timer, TODAY } from "./day";
import { addProjects, createPerson, planBlocks, signIn } from "./people";
import { said, setUpVoice, voiceButton } from "./voice";

async function checkScreen(page: Page, name: string) {
  await expect(page.locator("[aria-busy=true]")).toHaveCount(0);
  await expect(page.getByRole("main"), name).toHaveCount(1);
  await expect(page.getByRole("heading", { level: 1 }), name).toHaveCount(1);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations, name).toEqual([]);
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: 320, height: size.height });
  const extra = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(extra, `${name} scrolls sideways at 320px`).toBeLessThanOrEqual(0);
  await page.setViewportSize(size);
}

test("screens before signing in", async ({ page }) => {
  for (const path of [
    "/",
    "/sign-up",
    "/sign-in",
    "/sign-in?reason=google",
    "/forgot-password",
    "/confirm",
    "/reset-password",
    "/account-deleted",
  ]) {
    await page.goto(path);
    await checkScreen(page, path);
  }
  await page.goto("/sign-up");
  await page.getByRole("button", { name: "Create account" }).click();
  await checkScreen(page, "sign up with an error");
});

test("screens after signing in", async ({ page }) => {
  const { email } = await createPerson();
  await signIn(page, email);
  await expect(page).toHaveURL(/\/today$/);
  for (const path of ["/today", "/projects", "/reports", "/settings"]) {
    await page.goto(path);
    await checkScreen(page, path);
  }
  await page.getByRole("button", { name: "Add area" }).click();
  await checkScreen(page, "new area");
});

test("a planned day and its forms", async ({ page }) => {
  const { id, email } = await createPerson();
  const day = "2027-03-01";
  const long = "A very long name that has to be cut off somewhere ".repeat(3);
  await planBlocks(id, [
    { day, name: "Thesis", plan_start: 540, plan_end: 660, area: "Study" },
    { day, name: long, plan_start: 600, plan_end: 620, area: "Health" },
    { day, name: "Call", plan_start: 700, plan_end: 705 },
  ]);
  await signIn(page, email);
  await expect(page).toHaveURL(/\/today$/);
  await page.goto(`/today?day=${day}`);
  await expect(page.getByRole("button", { name: /^Thesis/ })).toBeVisible();
  await checkScreen(page, "a planned day");
  await page.getByRole("button", { name: /^Thesis/ }).click();
  await page.getByRole("textbox", { name: "Name" }).fill("");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Give it a name.")).toBeVisible();
  await checkScreen(page, "block details with an error");
});

test.describe("a day with recordings", () => {
  test.use({ timezoneId: "Asia/Dhaka" });

  test("and its forms", async ({ page }) => {
    const person = await createPerson();
    const day = TODAY;
    await planBlocks(person.id, [
      { day, name: "Read", plan_start: 540, plan_end: 600, recorded: [[at("09:10"), at("10:30")]] },
      { day, name: "Mail", plan_start: 660, plan_end: 720, area: "Study" },
      { day, name: "Call", recorded: [[at("12:30"), at("13:00")]] },
      { day, name: "Build", plan_start: 840, plan_end: 960, recorded: [[at("14:00"), null]] },
    ]);
    await openToday(page, person);
    await expect(timer(page)).toBeVisible();
    await checkScreen(page, "a day with recordings");
    await block(page, "Build").click();
    await checkScreen(page, "details while recording");
    await page.keyboard.press("Escape");
    await openAdd(page);
    await page.getByRole("button", { name: "Already did" }).click();
    await checkScreen(page, "add time already spent");
    await page.keyboard.press("Escape");
    await sheet(page).getByRole("button", { name: /not recorded from 13:00/ }).click();
    await checkScreen(page, "fill in a gap");
    await page.goto("/projects");
    await expect(timer(page)).toBeVisible();
    await checkScreen(page, "the timer on another page");
  });
});

test.describe("planning by voice", () => {
  test.use({ timezoneId: "Asia/Dhaka" });

  test("in every step", async ({ page }) => {
    const person = await createPerson();
    await planBlocks(person.id, [
      { day: TODAY, name: "A class with a rather long name", plan_start: 960, plan_end: 1020 },
    ]);
    const voice = await setUpVoice(page, { agreed: false });
    voice.answer("failed");
    await openToday(page, person);
    await expect(voiceButton(page)).toBeVisible();
    await checkScreen(page, "today with voice");
    await voiceButton(page).click();
    await checkScreen(page, "before the first recording");
    await page.getByRole("button", { name: "Start speaking" }).click();
    await expect(page.getByText("Listening")).toBeVisible();
    await checkScreen(page, "listening");
    await page.getByRole("button", { name: "Done" }).click();
    await expect(page.getByText("That did not work")).toBeVisible();
    await checkScreen(page, "voice that failed");
    voice.answer({
      heard: "কাল ব্যাংকে ফোন করব, meeting at 4",
      blocks: [
        said("Averylongnamewithoutspaces".repeat(4), TODAY, "16:00", "17:00", { lengthGiven: false }),
        said("ব্যাংকে ফোন", TODAY, null, null),
      ],
    });
    await page.getByRole("button", { name: "Send again" }).click();
    await expect(page.getByText("What time?")).toBeVisible();
    await checkScreen(page, "what was understood");
    await page.getByRole("button", { name: /^Change Avery/ }).click();
    await page.getByLabel("What", { exact: true }).fill("");
    await page.getByRole("button", { name: "Keep changes" }).click();
    await expect(page.getByText("Give it a name.")).toBeVisible();
    await checkScreen(page, "changing what was understood");
  });
});

test.describe("projects", () => {
  test.use({ timezoneId: "Asia/Dhaka" });

  test("and their forms", async ({ page }) => {
    const person = await createPerson();
    const long = "A very long name that has to be cut off somewhere ".repeat(3).trim();
    const [thesis] = await addProjects(person.id, [
      {
        name: "Thesis",
        deadline: TODAY,
        tasks: [
          { name: "Outline", due: "2026-01-05" },
          { name: long },
          { name: "Build" },
          { name: "Sketch", done: true },
        ],
      },
      { name: long, deadline: "2026-01-01" },
      { name: "Update CV", finished: true },
    ]);
    await planBlocks(person.id, [
      { day: TODAY, name: "Sketch", project: "Thesis", recorded: [[at("09:10"), at("10:30")]] },
      { day: TODAY, name: "Build", project: "Thesis", task: "Build", recorded: [[at("14:00"), null]] },
    ]);
    await openToday(page, person);
    await checkScreen(page, "a day with tasks to plan");
    await openAdd(page);
    await checkScreen(page, "add with tasks to pick");
    await page.getByRole("button", { name: /^Outline/ }).click();
    await checkScreen(page, "add a task to a day");
    await page.goto("/projects");
    await page.getByRole("button", { name: "Show 1 finished project" }).click();
    await checkScreen(page, "the list of projects");
    await page.getByRole("button", { name: "New project" }).click();
    await page.getByRole("button", { name: "Create project" }).click();
    await checkScreen(page, "new project with an error");
    await page.goto(`/project?id=${thesis}`);
    await page.getByRole("button", { name: "Show 1 done" }).click();
    await checkScreen(page, "one project");
    await page.getByRole("button", { name: "Add task" }).click();
    await expect(page.getByText("Give the task a name.")).toBeVisible();
    await checkScreen(page, "new task with an error");
    await page.getByRole("button", { name: "Outline", exact: true }).click();
    await checkScreen(page, "task details");
    await page.goto("/project?id=nothing");
    await expect(page.getByText("This project is not here")).toBeVisible();
    await checkScreen(page, "a project that is not here");
  });
});

test.describe("reports", () => {
  test.use({ timezoneId: "Asia/Dhaka" });

  test("on a day and a week", async ({ page }) => {
    const person = await createPerson();
    const day = TODAY;
    const long = "Averylongnamewithoutspaces".repeat(4);
    await addProjects(person.id, [{ name: long }]);
    await planBlocks(person.id, [
      { day, name: long, project: long, plan_start: 540, plan_end: 600, recorded: [[at("09:10"), at("10:30")]] },
      { day, name: "Mail", plan_start: 660, plan_end: 720, area: "Study" },
      { day, name: "Call", recorded: [[at("12:30"), at("13:00")]] },
      { day, name: "Build", plan_start: 840, plan_end: 960, area: "Health", recorded: [[at("14:00"), null]] },
    ]);
    await openToday(page, person);
    for (const path of ["/reports", "/reports?view=week"]) {
      await page.goto(path);
      await expect(page.getByText("Where your time went")).toBeVisible();
      await checkScreen(page, path);
    }
  });
});

test("the setup screen", async ({ page }) => {
  const { email } = await createPerson({ setUp: false });
  await signIn(page, email);
  await expect(page.getByRole("button", { name: "Plan my first day" })).toBeVisible();
  await checkScreen(page, "setup");
});
