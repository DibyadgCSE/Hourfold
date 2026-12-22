import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { createPerson, planBlocks, signIn } from "./people";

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

test("the setup screen", async ({ page }) => {
  const { email } = await createPerson({ setUp: false });
  await signIn(page, email);
  await expect(page.getByLabel("My day starts at")).toBeVisible();
  await checkScreen(page, "setup");
});
