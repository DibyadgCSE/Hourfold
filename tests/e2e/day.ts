import { expect, type Page } from "@playwright/test";
import { signIn } from "./people";

// The browser's clock stands still yesterday, at 14:20 unless a test moves it.
// A time in the past keeps the sign-in, which uses the real clock, from looking
// out of date.
const dayAt = (daysFromNow: number) =>
  new Date(Date.now() + daysFromNow * 86_400_000).toLocaleDateString("en-CA", {
    timeZone: "Asia/Dhaka",
  });
export const YESTERDAY = dayAt(-2);
export const TODAY = dayAt(-1);
export const TOMORROW = dayAt(0);

/** A moment today, such as "14:20" or "14:20:30". */
export const at = (time: string, day = TODAY) =>
  `${day}T${time.length === 5 ? `${time}:00` : time}+06:00`;

/** Sets the clock of the browser, and of the server as far as it is asked. */
export async function setClock(page: Page, time: string, day = TODAY) {
  await page.clock.setFixedTime(new Date(at(time, day)));
  await page.unroute("**/rpc/server_time");
  await page.route("**/rpc/server_time", (route) =>
    route.request().method() === "OPTIONS"
      ? route.continue()
      : route.fulfill({
          json: new Date(at(time, day)).toISOString(),
          headers: { "access-control-allow-origin": "*" },
        }),
  );
}

export const isPhone = (page: Page) => page.viewportSize()!.width <= 820;

export const sheet = (page: Page) =>
  page.getByRole("region", { name: "Your day", exact: true });

export const block = (page: Page, name: string) =>
  sheet(page).getByRole("button", { name: new RegExp(`^${name},`) });

export async function openToday(page: Page, person: { email: string }, time = "14:20") {
  await setClock(page, time);
  await signIn(page, person.email);
  await expect(sheet(page)).toBeVisible();
}

export async function openAdd(page: Page) {
  await page
    .getByRole("button", { name: isPhone(page) ? "Add" : "Add block", exact: true })
    .click();
  return page.getByRole("dialog", { name: "Add to your day" });
}

/** The running timer: a panel on PC, a bar on phone. */
export const timer = (page: Page) =>
  page.getByRole("region", {
    name: isPhone(page) ? "Recording now, phone" : "Recording now",
    exact: true,
  });
