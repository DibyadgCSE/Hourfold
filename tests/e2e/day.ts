import { expect, type Page, type Request } from "@playwright/test";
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

const SERVER_TIME = "**/rpc/server_time";

/** For each page, the server's time and the questions about it still open. */
const servers = new WeakMap<Page, { time: Date | null; asked: Set<Request> }>();

async function serverOf(page: Page) {
  const known = servers.get(page);
  if (known) return known;
  const asked = new Set<Request>();
  const server = { time: null as Date | null, asked };
  servers.set(page, server);
  page.on("requestfinished", (request) => asked.delete(request));
  page.on("requestfailed", (request) => asked.delete(request));
  await page.route(SERVER_TIME, (route) => {
    if (route.request().method() === "OPTIONS") return route.continue();
    if (!server.time) return route.abort();
    asked.add(route.request());
    return route.fulfill({
      json: server.time.toISOString(),
      headers: { "access-control-allow-origin": "*" },
    });
  });
  return server;
}

/**
 * Sets the clock of the browser, and of the server as far as it is asked. The app
 * compares the two around each question, and a clock that jumps in between would
 * look wrong to it. So this waits for open questions, and refuses new ones.
 */
export async function setClock(page: Page, time: string, day = TODAY) {
  const server = await serverOf(page);
  server.time = null;
  await expect.poll(() => server.asked.size).toBe(0);
  const now = new Date(at(time, day));
  await page.clock.setFixedTime(now);
  // One from just before may still be on its way here.
  await page.waitForTimeout(200);
  server.time = now;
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
