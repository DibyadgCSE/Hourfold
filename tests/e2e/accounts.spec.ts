import { expect, test } from "@playwright/test";
import { createPerson, linkFor, newEmail, PASSWORD, savedFor, signIn } from "./people";

test("sign up, confirm on another device, set up the day", async ({ page, browser }) => {
  const email = newEmail();
  await page.goto("/");
  await page.getByRole("link", { name: "Create account" }).click();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeFocused();
  await expect(page.getByText(email)).toBeVisible();

  const link = await linkFor(email, /Confirm your email/);
  const phone = await (await browser.newContext()).newPage();
  await phone.goto(link);
  await expect(phone.getByRole("heading", { name: "Set up your day" })).toBeVisible();

  await phone.getByLabel("My day starts at").fill("07:30");
  await phone.getByLabel("and ends at").fill("07:00");
  await phone.getByRole("button", { name: "Family" }).click();
  await phone.getByLabel("Your own area").fill("Garden");
  await phone.getByLabel("Your own area").press("Enter");
  await expect(phone.getByRole("button", { name: "Garden" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await phone.getByRole("button", { name: "Plan my first day" }).click();
  await expect(phone.getByText("Your day needs to end after it starts.")).toBeVisible();

  await phone.getByLabel("and ends at").fill("23:00");
  await phone.getByRole("button", { name: "Plan my first day" }).click();
  await expect(phone).toHaveURL(/\/today$/);
  const timeLeft = phone.getByRole("region", { name: "Time left today" });
  await expect(timeLeft.getByText("07:30", { exact: true })).toBeVisible();
  await expect(timeLeft.getByText("23:00", { exact: true })).toBeVisible();

  await phone.goto("/settings");
  await expect(phone.getByRole("button", { name: /^Rename/ })).toHaveCount(4);
  await expect(phone.getByRole("button", { name: "Rename Garden" })).toBeVisible();

  // The link worked once. It does not work again.
  const later = await (await browser.newContext()).newPage();
  await later.goto(link);
  await expect(
    later.getByRole("heading", { name: "This link no longer works" }),
  ).toBeVisible();
});

test("sign up says what is wrong with the email and password", async ({ page }) => {
  await page.goto("/sign-up");
  await page.getByLabel("Email").fill("you@example");
  await page.getByLabel("Password").fill("12345");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByLabel("Email")).toBeFocused();
  await expect(page.getByLabel("Email")).toHaveAccessibleDescription(/full email address/);

  await page.getByLabel("Email").fill(newEmail());
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByLabel("Password")).toBeFocused();
  await expect(page.getByLabel("Password")).toHaveAccessibleDescription(
    /This one has 5/,
  );
  await expect(page.getByLabel("Password")).toHaveValue("12345");
});

test("sign up does not reveal that an account exists", async ({ page }) => {
  const { email } = await createPerson();
  await page.goto("/sign-up");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("another password");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
});

test("a wrong password is refused, and what was typed stays", async ({ page }) => {
  const { email } = await createPerson();
  await signIn(page, email, "not the password");
  await expect(page.getByLabel("Password")).toBeFocused();
  await expect(page.getByLabel("Password")).toHaveAccessibleDescription(/do not match/);
  await expect(page.getByLabel("Email")).toHaveValue(email);
});

test("signing in before confirming offers a new link", async ({ page }) => {
  const email = newEmail();
  await page.goto("/sign-up");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();

  await signIn(page, email);
  await expect(page.getByText("This email address is not confirmed yet.")).toBeVisible();
  // Supabase sends one email a second here, and one a minute online.
  await page.waitForTimeout(1100);
  await page.getByRole("button", { name: "get a new link" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
});

test("someone who has not finished setup is taken there", async ({ page }) => {
  const { email } = await createPerson({ setUp: false });
  await signIn(page, email);
  await expect(page).toHaveURL(/\/set-up$/);
  await page.goto("/settings");
  await expect(page).toHaveURL(/\/set-up$/);
});

test("a forgotten password can be replaced, once", async ({ page, browser }) => {
  const { email } = await createPerson();
  const other = await (await browser.newContext()).newPage();
  await signIn(other, email);
  await expect(other).toHaveURL(/\/today$/);

  await page.goto("/sign-in");
  await page.getByRole("link", { name: "Forgot your password?" }).click();
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send the link" }).click();
  await expect(page.getByText(`If there is an account for ${email}`)).toBeVisible();

  const link = await linkFor(email, /new Hourfold password/);
  await page.goto(link);
  await expect(page.getByText(`For ${email}`)).toBeVisible();
  await page.getByLabel("New password").fill("a brand new one");
  await page.getByRole("button", { name: "Save and sign in" }).click();
  await expect(page).toHaveURL(/\/today$/);

  const fresh = await (await browser.newContext()).newPage();
  await fresh.goto(link);
  await expect(
    fresh.getByRole("heading", { name: "This link no longer works" }),
  ).toBeVisible();
  await signIn(fresh, email);
  await expect(fresh.getByText(/do not match/)).toBeVisible();
  await signIn(fresh, email, "a brand new one");
  await expect(fresh).toHaveURL(/\/today$/);
});

test("asking for a reset looks the same without an account", async ({ page }) => {
  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill(newEmail());
  await page.getByRole("button", { name: "Send the link" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
});

test("too many tries and problems on our side are explained", async ({ page }) => {
  const answer = (status: number, code: string) =>
    page.route("**/auth/v1/token*", (route) =>
      route.fulfill({ status, json: { error_code: code, msg: "internal words" } }),
    );
  await answer(429, "over_request_rate_limit");
  await signIn(page, newEmail());
  await expect(page.getByText("Too many tries. Wait a few minutes")).toBeVisible();

  await page.unrouteAll();
  await answer(500, "unexpected_failure");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Something went wrong on our side")).toBeVisible();
  await expect(page.getByText("internal words")).toHaveCount(0);
});

test("a lost connection keeps what was typed", async ({ page }) => {
  const { email } = await createPerson();
  await page.goto("/sign-in");
  await page.route("**/auth/v1/**", (route) => route.abort());
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("No connection, so nothing was sent.")).toBeVisible();
  await page.unrouteAll();
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/today$/);
});

test("a slow answer says so and cannot be sent twice", async ({ page }) => {
  await page.route("**/auth/v1/token*", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 3500));
    await route.continue();
  });
  await signIn(page, newEmail());
  await expect(page.getByRole("button", { name: "Signing in" })).toBeDisabled();
  await expect(page.getByText("Your connection seems slow.")).toBeVisible();
});

test("setup keeps the answers when saving fails", async ({ page }) => {
  const { id, email } = await createPerson({ setUp: false });
  await signIn(page, email);
  await page.getByLabel("My day starts at").fill("06:15");
  await page.route("**/rpc/finish_setup", (route) => route.abort());
  await page.getByRole("button", { name: "Plan my first day" }).click();
  await expect(page.getByText("No connection, so this is not saved.")).toBeVisible();
  await expect(page.getByLabel("My day starts at")).toHaveValue("06:15");
  await page.unrouteAll();
  await page.getByRole("button", { name: "Plan my first day" }).click();
  await expect(page).toHaveURL(/\/today$/);
  expect((await savedFor(id)).profile).toMatchObject({ day_start: 375 });
});

test("the link in an email opens the address it was asked for at", async ({ page }) => {
  // The local Site URL is localhost, so this address only comes from the request.
  const site = "http://127.0.0.1:3000";
  const { email } = await createPerson();
  await page.goto(`${site}/forgot-password`);
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: /send/i }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  expect(await linkFor(email, /Choose a new Hourfold password/)).toContain(
    `${site}/reset-password?token_hash=`,
  );
});
