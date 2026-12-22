import { expect, test, type Page } from "@playwright/test";
import { createPerson, signIn } from "./people";

const time = (page: Page) => page.getByRole("slider", { name: "Time of day" });
const sample = (page: Page) => page.getByRole("region", { name: "A sample day to try" });

test("the sample day plays once and stops in the afternoon", async ({ page }) => {
  await page.goto("/");
  await expect(time(page)).toHaveValue("860");
  await expect(sample(page)).toContainText("14:20");
  await expect(
    sample(page).getByText("recording", { exact: true }).first(),
  ).toBeVisible();
});

test("the sample day follows the slider", async ({ page }) => {
  await page.goto("/");
  await time(page).focus();
  await page.keyboard.press("Home");
  await expect(sample(page)).toContainText("Nothing recorded yet");
  await expect(sample(page)).not.toContainText("Call from landlord");
  await page.keyboard.press("End");
  await expect(time(page)).toHaveAttribute(
    "aria-valuetext",
    "20:00, 8h 30m planned, 8h 5m recorded",
  );
  await expect(sample(page)).toContainText("Call from landlord");
  await expect(sample(page)).toContainText("1h 55m, 25m over");
  await expect(sample(page)).toContainText("did not happen");
  // It does not start playing again.
  await page.waitForTimeout(300);
  await expect(time(page)).toHaveValue("1200");
});

test("the sample day stands still for people who want less motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.waitForTimeout(300);
  await expect(time(page)).toHaveValue("860");
});

test("the ways in lead to signing up and signing in", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "See how it works" }).click();
  await expect(page.getByRole("region", { name: "How it works" })).toBeFocused();
  await expect(page.getByRole("heading", { name: "Plan it" })).toBeInViewport();
  await page.getByRole("link", { name: "Plan your first day" }).last().click();
  await expect(page).toHaveURL(/\/sign-up$/);
  await page.goto("/");
  await page
    .getByRole("navigation", { name: "Account" })
    .getByRole("link", { name: "Sign in" })
    .click();
  await expect(page).toHaveURL(/\/sign-in$/);
});

test("someone who is signed in goes straight to their day", async ({ page }) => {
  const { email } = await createPerson();
  await signIn(page, email);
  await expect(page).toHaveURL(/\/today$/);
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Create account" })).toHaveCount(0);
  await page.getByRole("link", { name: "Open your day" }).first().click();
  await expect(page).toHaveURL(/\/today$/);
});
