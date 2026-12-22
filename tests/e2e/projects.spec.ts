import { expect, test, type Page } from "@playwright/test";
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
} from "./day";
import {
  addProjects,
  createPerson,
  planBlocks,
  savedBlocks,
  savedProjects,
  savedRecordings,
} from "./people";

test.use({ timezoneId: "Asia/Dhaka" });

let person: { id: string; email: string };
test.beforeEach(async () => {
  person = await createPerson();
});

const undo = (page: Page) => page.getByRole("button", { name: "Undo" }).click();
const title = (page: Page) => page.getByRole("heading", { level: 1 });
const tasks = (page: Page) => page.getByRole("region", { name: "Tasks", exact: true });
const taskLine = (page: Page, name: string) =>
  tasks(page).getByRole("listitem").filter({ hasText: name });
/** One line in the list of projects. */
const line = (page: Page, name: string) =>
  page.getByRole("main").getByRole("listitem").filter({ hasText: name });

const thesis = {
  name: "Thesis",
  deadline: "2030-01-29",
  tasks: [{ name: "Outline", due: "2030-01-05" }, { name: "Read" }],
};

test("a new project with its first tasks", async ({ page }) => {
  await openToday(page, person);
  await page.goto("/projects");
  await page.getByRole("button", { name: "Create a project" }).click();
  const dialog = page.getByRole("dialog", { name: "New project" });
  await dialog.getByRole("button", { name: "Create project" }).click();
  await expect(dialog.getByLabel("Name")).toBeFocused();
  await expect(dialog.getByText("Give the project a name.")).toBeVisible();

  await dialog.getByLabel("Name").fill("Portfolio site");
  await dialog.getByLabel("Deadline (optional)").fill("2030-01-15");
  await dialog.getByLabel("First tasks (optional)").fill("Build homepage");
  await dialog.getByRole("button", { name: "Add another task" }).click();
  await expect(dialog.getByLabel("Task 2")).toBeFocused();
  await dialog.getByLabel("Task 2").fill("Publish");
  await dialog.getByRole("button", { name: "Add another task" }).click();
  await dialog.getByRole("button", { name: "Create project" }).click();

  await expect(title(page)).toHaveText("Portfolio site");
  await expect(page.getByText("Tue 15 Jan")).toBeVisible();
  await expect(tasks(page).getByRole("checkbox")).toHaveCount(2);
  expect(await savedProjects(person.id)).toEqual([
    {
      name: "Portfolio site",
      deadline: "2030-01-15",
      finished: false,
      open: ["Build homepage", "Publish"],
      done: [],
    },
  ]);

  await undo(page);
  await expect(page.getByText("Portfolio site removed again")).toBeVisible();
  await expect(page.getByText("This project is not here")).toBeVisible();
  expect(await savedProjects(person.id)).toEqual([]);
});

test("tasks can be added, changed, ticked off and deleted", async ({ page }) => {
  const [id] = await addProjects(person.id, [thesis]);
  await openToday(page, person);
  await page.goto(`/project?id=${id}`);
  await expect(taskLine(page, "Outline")).toContainText("Due Sat 5 Jan");

  const name = page.getByRole("textbox", { name: "New task" });
  await name.fill("Write");
  await page.getByLabel("Due date, optional").fill("2020-01-01");
  await name.press("Enter");
  await expect(taskLine(page, "Write")).toContainText("Due Wed 1 Jan");
  await expect(name).toHaveValue("");
  await expect(name).toBeFocused();

  await taskLine(page, "Outline").getByRole("checkbox").click();
  await expect(page.getByText("Outline done")).toBeVisible();
  await expect(taskLine(page, "Outline")).toHaveCount(0);
  await expect(taskLine(page, "Read").getByRole("checkbox")).toBeFocused();
  await expect(page.getByText("1 of 3")).toBeVisible();
  await page.getByRole("button", { name: "Show 1 done" }).click();
  await expect(taskLine(page, "Outline").getByRole("checkbox")).toBeChecked();
  await undo(page);
  await expect(page.getByText("Outline is open again")).toBeVisible();
  await expect(page.getByText("0 of 3")).toBeVisible();

  await page.getByRole("button", { name: "Read", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Task" });
  await dialog.getByLabel("Name").fill("Read more");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(taskLine(page, "Read more")).toBeVisible();

  await page.getByRole("button", { name: "Read more", exact: true }).click();
  await dialog.getByRole("button", { name: "Delete task" }).click();
  await expect(taskLine(page, "Read more")).toHaveCount(0);
  await expect(page.getByText(/^Read more deleted/)).toBeVisible();
  expect((await savedProjects(person.id))[0]!.open).toEqual(["Outline", "Write"]);
  await undo(page);
  await expect(taskLine(page, "Read more")).toBeVisible();
});

test("a project adds up the time that was recorded on it", async ({ page }) => {
  const [id] = await addProjects(person.id, [thesis]);
  const long = "2025-03-04";
  await planBlocks(person.id, [
    {
      day: long,
      name: "Outline",
      project: "Thesis",
      task: "Outline",
      recorded: [[at("09:00", long), at("11:00", long)]],
    },
    {
      day: TODAY,
      name: "Notes",
      project: "Thesis",
      recorded: [[at("09:00"), at("09:45")]],
    },
    { day: TODAY, name: "Call", recorded: [[at("10:00"), at("11:00")]] },
    {
      day: TODAY,
      name: "Read",
      project: "Thesis",
      task: "Read",
      plan_start: 840,
      plan_end: 900,
      recorded: [[at("14:00"), null]],
    },
  ]);
  await openToday(page, person);
  await expect(block(page, "Notes")).toHaveAccessibleName(/^Notes, Thesis, /);
  await page.goto("/projects");
  await expect(line(page, "Thesis")).toContainText("Recording: Read");
  await expect(line(page, "Thesis")).toContainText("3h 5m");
  await expect(line(page, "Thesis")).toContainText("0 of 2 done");
  if (!isPhone(page)) {
    await expect(line(page, "Thesis")).toContainText("1h 5m");
    await expect(timer(page)).toContainText("Thesis, planned until 15:00");
  }
  await page.getByRole("link", { name: "Thesis" }).click();
  await expect(page).toHaveURL(new RegExp(`/project\\?id=${id}$`));
  await expect(taskLine(page, "Outline")).toContainText("2h spent");
  await expect(taskLine(page, "Read")).toContainText("Recording now, 20m spent");
  const side = page.getByRole("complementary", { name: "Time on this project" });
  await expect(side).toContainText("Today, 14:00–now");
  await expect(side).toContainText("Tue 4 Mar, 09:00–11:00");

  await setClock(page, "14:50");
  await expect(taskLine(page, "Read")).toContainText("50m spent");
});

test("a task goes onto a day from its project", async ({ page }) => {
  const [id] = await addProjects(person.id, [thesis]);
  await openToday(page, person);
  await page.goto(`/project?id=${id}`);
  await page.getByRole("button", { name: "Add to day, Outline" }).click();
  const dialog = page.getByRole("dialog", { name: "Outline" });
  await expect(dialog).toContainText("Thesis, due Sat 5 Jan");
  await dialog.getByLabel("Day").fill(TOMORROW);
  await dialog.getByLabel("From").fill("09:00");
  await dialog.getByRole("button", { name: "Add block" }).click();
  await expect(taskLine(page, "Outline")).toContainText("Planned tomorrow 09:00");
  await expect(page).toHaveURL(/\/project/);

  // It keeps the block it was planned in when it starts on that day.
  await setClock(page, "09:10", TOMORROW);
  await page.reload();
  await page.getByRole("button", { name: "Add to day, Outline" }).click();
  await dialog.getByRole("button", { name: "Start now" }).click();
  await dialog.getByRole("button", { name: "Start recording" }).click();
  await expect(taskLine(page, "Outline")).toContainText("Recording now");
  expect(await savedBlocks(person.id)).toMatchObject([
    { day: TOMORROW, name: "Outline", plan_start: 540, plan_end: 600 },
  ]);
  expect(await savedRecordings(person.id)).toEqual(["Outline 09:10:00-now"]);
});

test("a task is picked while adding to the day, and ticked off after", async ({ page }) => {
  await addProjects(person.id, [thesis]);
  await openToday(page, person);
  await openAdd(page);
  await page.getByRole("button", { name: /^Outline/ }).click();
  const dialog = page.getByRole("dialog", { name: "Outline" });
  await expect(dialog.getByRole("heading", { name: "Outline" })).toBeFocused();
  await dialog.getByRole("button", { name: "Add block" }).click();
  await expect(block(page, "Outline")).toHaveAccessibleName(/^Outline, Thesis, /);

  // What is planned is not offered again.
  await openAdd(page);
  await expect(page.getByRole("button", { name: /^Read/ })).toBeVisible();
  await expect(page.getByRole("dialog").getByRole("button", { name: /^Outline/ })).toHaveCount(0);
  await page.keyboard.press("Escape");

  await block(page, "Outline").click();
  await page.getByLabel("Mark the task as done").check();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Changes saved")).toBeVisible();
  expect((await savedProjects(person.id))[0]!.done).toEqual(["Outline"]);
  await undo(page);
  await expect(page.getByText("Changed back")).toBeVisible();
  expect((await savedProjects(person.id))[0]!.done).toEqual([]);

  // Another label takes the block off the task.
  await block(page, "Outline").click();
  await page.getByLabel("Project or area").selectOption("Study");
  await expect(page.getByLabel("Mark the task as done")).toHaveCount(0);
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(block(page, "Outline")).toHaveAccessibleName(/^Outline, Study, /);
});

test("a task can be dragged onto the day", async ({ page }) => {
  test.skip(isPhone(page), "Dragging needs a mouse");
  await addProjects(person.id, [thesis]);
  await openToday(page, person);
  const side = page.getByRole("complementary");
  const lane = sheet(page).locator("[data-lane]");
  const now = (await page.locator("[data-now]").boundingBox())!;
  const area = (await lane.boundingBox())!;
  // Ten minutes after 15:30, so it has to land on a quarter of an hour.
  const y = now.y - area.y + ((15 * 60 + 40 - (14 * 60 + 20)) / 60) * 80;
  await side.getByText("Outline", { exact: true }).dragTo(lane, {
    targetPosition: { x: 100, y },
  });
  await expect(page.getByText("Outline planned for today at 15:45")).toBeVisible();
  await expect(block(page, "Outline")).toHaveAccessibleName(
    "Outline, Thesis, 15:45 to 16:45, planned",
  );
  await expect(side.getByText("Outline", { exact: true })).toHaveCount(0);
  await undo(page);
  await expect(side.getByText("Outline", { exact: true })).toBeVisible();
});

test("a project can be finished, reopened and deleted", async ({ page }) => {
  const [id] = await addProjects(person.id, [thesis, { name: "Kitchen" }]);
  await planBlocks(person.id, [
    {
      day: TODAY,
      name: "Outline",
      project: "Thesis",
      task: "Outline",
      recorded: [[at("09:00"), at("10:00")]],
    },
  ]);
  await openToday(page, person);
  await page.goto(`/project?id=${id}`);
  await page.getByRole("button", { name: "Finish project" }).click();
  await expect(page.getByRole("button", { name: "Reopen" })).toBeVisible();
  await page.getByRole("link", { name: "All projects" }).click();
  await expect(line(page, "Kitchen")).toBeVisible();
  await expect(line(page, "Thesis")).toHaveCount(0);
  await page.getByRole("button", { name: "Show 1 finished project" }).click();
  await page.getByRole("link", { name: "Thesis" }).click();
  await page.getByRole("button", { name: "Reopen" }).click();
  await expect(page.getByRole("button", { name: "Finish project" })).toBeVisible();

  await page.getByRole("button", { name: "Edit" }).click();
  await page.getByRole("button", { name: "Delete project" }).click();
  await expect(title(page)).toHaveText("Projects");
  await expect(line(page, "Thesis")).toHaveCount(0);
  expect(await savedProjects(person.id)).toMatchObject([{ name: "Kitchen" }]);
  expect(await savedRecordings(person.id)).toEqual(["Outline 09:00:00-10:00:00"]);

  await undo(page);
  await expect(page.getByText("Thesis is back")).toBeVisible();
  await expect(line(page, "Thesis")).toContainText("1h");
  expect(await savedProjects(person.id)).toMatchObject([
    { name: "Thesis", open: ["Outline", "Read"] },
    { name: "Kitchen" },
  ]);
  await page.getByRole("link", { name: "Thesis" }).click();
  await expect(taskLine(page, "Outline")).toContainText("1h spent");
});

test("a change shows on the other device by itself", async ({ page, browser }) => {
  const [id] = await addProjects(person.id, [thesis]);
  await openToday(page, person);
  const context = await browser.newContext({ timezoneId: "Asia/Dhaka" });
  const other = await context.newPage();
  await openToday(other, person);
  await other.goto(`/project?id=${id}`);
  await page.goto(`/project?id=${id}`);
  await expect(taskLine(other, "Read")).toBeVisible();
  await taskLine(page, "Read").getByRole("checkbox").click();
  await expect(taskLine(other, "Read")).toHaveCount(0);
  await expect(other.getByText("1 of 2")).toBeVisible();
  await context.close();
});

test("a form keeps what was typed when saving fails", async ({ page }) => {
  const [id] = await addProjects(person.id, [thesis]);
  await openToday(page, person);
  await page.goto(`/project?id=${id}`);
  const name = page.getByRole("textbox", { name: "New task" });
  await page.route("**/rpc/save_day", (route) => route.abort());
  await name.fill("Write");
  await name.press("Enter");
  await expect(page.getByText(/What you entered is still here/)).toBeVisible();
  await expect(name).toHaveValue("Write");
  await taskLine(page, "Read").getByRole("checkbox").click();
  await expect(page.getByText(/Nothing was changed/)).toBeVisible();
  await expect(taskLine(page, "Read").getByRole("checkbox")).not.toBeChecked();

  await page.unroute("**/rpc/save_day");
  await page.getByRole("button", { name: "Add task" }).click();
  await expect(taskLine(page, "Write")).toHaveCount(1);
});

test("projects that do not load can be tried again", async ({ page }) => {
  await addProjects(person.id, [thesis]);
  await openToday(page, person);
  await page.route("**/rest/v1/tasks?*", (route) =>
    route.fulfill({ status: 400, json: {} }),
  );
  await page.goto("/projects");
  await expect(page.getByText("We could not load your projects")).toBeVisible();
  await page.unroute("**/rest/v1/tasks?*");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(line(page, "Thesis")).toBeVisible();
});
