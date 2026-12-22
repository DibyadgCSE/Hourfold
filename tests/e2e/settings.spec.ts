import { expect, test } from "@playwright/test";
import { accountExists, createPerson, savedFor, signIn } from "./people";

let person: { id: string; email: string };

test.beforeEach(async ({ page }) => {
  person = await createPerson();
  await signIn(page, person.email);
  await expect(page).toHaveURL(/\/today$/);
  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
});

test("changes to the day are saved and can be undone", async ({ page }) => {
  await page.getByLabel("Starts at").fill("09:30");
  await page.getByLabel("Starts at").blur();
  await expect(page.getByText("Settings saved")).toBeVisible();
  expect((await savedFor(person.id)).profile).toMatchObject({ day_start: 570 });

  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("Settings changed back")).toBeVisible();
  await expect(page.getByLabel("Starts at")).toHaveValue("08:00");
  expect((await savedFor(person.id)).profile).toMatchObject({ day_start: 480 });

  await page.getByLabel("Week starts on").selectOption("Saturday");
  await expect(page.getByText("Settings saved")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Week starts on")).toHaveValue("6");
});

test("a day that ends before it starts is refused", async ({ page }) => {
  await page.getByLabel("Ends at").fill("07:00");
  await page.getByLabel("Ends at").blur();
  await expect(page.getByText("Your day needs to end after it starts.")).toBeVisible();
  await expect(page.getByLabel("Ends at")).toHaveValue("22:00");
});

test("a day can end at midnight", async ({ page }) => {
  await page.getByLabel("Ends at").fill("00:00");
  await page.getByLabel("Ends at").blur();
  await expect(page.getByText("Settings saved")).toBeVisible();
  await expect(page.getByLabel("Ends at")).toHaveValue("00:00");
  expect((await savedFor(person.id)).profile).toMatchObject({ day_end: 1440 });
});

test("areas can be added, renamed, removed and brought back", async ({ page }) => {
  await page.getByRole("button", { name: "Add area" }).click();
  const dialog = page.getByRole("dialog", { name: "New area" });
  await dialog.getByLabel("Name").fill("study");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog.getByText("You already have an area with that name.")).toBeVisible();
  await dialog.getByLabel("Name").fill("Music");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("button", { name: "Add area" })).toBeFocused();

  await page.getByRole("button", { name: "Rename Music" }).click();
  await page.getByRole("textbox", { name: "Name" }).fill("Piano");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Music is now Piano")).toBeVisible();

  await page.getByRole("button", { name: "Remove Study" }).click();
  await expect(page.getByText("Study removed.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Settings" })).toBeFocused();
  expect((await savedFor(person.id)).areas).toEqual(["Health", "Piano"]);
  await page.keyboard.press("Control+z");
  await expect(page.getByText("Study is back")).toBeVisible();
  expect((await savedFor(person.id)).areas).toEqual(["Study", "Health", "Piano"]);
});

test("Escape closes a dialog and returns to its button", async ({ page }) => {
  await page.getByRole("button", { name: "Rename Study" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.getByRole("button", { name: "Rename Study" })).toBeFocused();
});

test("a change that does not save is taken back", async ({ page }) => {
  await page.route("**/rest/v1/**", (route) => route.abort());
  await page.getByRole("button", { name: "Remove Study" }).click();
  await expect(page.getByText("No connection, so this is not saved.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Rename Study" })).toBeVisible();

  await page.getByRole("button", { name: "Add area" }).click();
  await page.getByRole("textbox", { name: "Name" }).fill("Music");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("What you typed is still here.")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Name" })).toHaveValue("Music");
});

test("losing the connection is shown until it is back", async ({ page, context }) => {
  await context.setOffline(true);
  await expect(page.getByText(/No connection since \d\d:\d\d/)).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByText(/No connection since/)).toBeHidden();
});

test("a failed load offers another try", async ({ page }) => {
  await page.route("**/rest/v1/**", (route) => route.fulfill({ status: 400, json: {} }));
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "We could not load Hourfold" }),
  ).toBeVisible();
  await page.unrouteAll();
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
});

test("signing out closes this device only", async ({ page, browser }) => {
  const other = await (await browser.newContext()).newPage();
  await signIn(other, person.email);
  await expect(other).toHaveURL(/\/today$/);

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
  await page.goto("/today");
  await expect(page).toHaveURL(/\/sign-in$/);

  await other.reload();
  await expect(other).toHaveURL(/\/today$/);
});

test("another tab says that you were signed out", async ({ page, context }) => {
  const tab = await context.newPage();
  await tab.goto("/today");
  await expect(tab.getByText("Nothing planned yet").first()).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
  await expect(tab.getByText("You were signed out.")).toBeVisible();
});

test("deleting the account removes it for good", async ({ page }) => {
  await page.getByRole("button", { name: "Delete account" }).click();
  const dialog = page.getByRole("dialog", { name: "Delete your account" });
  await dialog.getByRole("button", { name: "Delete my account" }).click();
  await expect(dialog.getByText("Type the word delete to go on.")).toBeVisible();
  expect(await accountExists(person.id)).toBe(true);

  await dialog.getByLabel("Type delete to confirm").fill("delete");
  await dialog.getByRole("button", { name: "Delete my account" }).click();
  await expect(page.getByRole("heading", { name: "Your account is deleted" })).toBeVisible();
  expect(await accountExists(person.id)).toBe(false);
  expect(await savedFor(person.id)).toEqual({ profile: null, areas: [] });
});
