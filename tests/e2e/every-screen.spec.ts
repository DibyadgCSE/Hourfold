import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { createPerson, signIn } from "./people";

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

test("the setup screen", async ({ page }) => {
  const { email } = await createPerson({ setUp: false });
  await signIn(page, email);
  await expect(page.getByLabel("My day starts at")).toBeVisible();
  await checkScreen(page, "setup");
});
