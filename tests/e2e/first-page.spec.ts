import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("shows the Hourfold logo and what this page is", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle("Hourfold");
  const logo = page.getByRole("img", { name: "Hourfold" });
  await expect(logo).toBeVisible();
  expect(
    await logo.evaluate((image: HTMLImageElement) => image.naturalWidth),
  ).toBeGreaterThan(0);
  await expect(page.getByRole("main").getByRole("heading", { level: 1 })).toBeVisible();
});

test("uses the Hourfold font, including letters like ş and ł", async ({ page }) => {
  await page.goto("/");
  const loaded = await page.evaluate(async () => {
    const faces = await document.fonts.load(
      '500 1rem "Instrument Sans Variable"',
      "Hourfold şł",
    );
    return faces.map((face) => face.status);
  });
  expect(loaded).toEqual(["loaded", "loaded"]);
});

test("has no accessibility problems", async ({ page }) => {
  await page.goto("/");
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations).toEqual([]);
});

test("never scrolls sideways, down to 320px", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  const [content, screen] = await page.evaluate(() => [
    document.documentElement.scrollWidth,
    document.documentElement.clientWidth,
  ]);
  expect(content).toBeLessThanOrEqual(screen);
});

test("can be added to a phone's home screen", async ({ page, request }) => {
  await page.goto("/");
  const href = await page.locator('link[rel="manifest"]').getAttribute("href");
  const manifest = await (await request.get(href!)).json();
  expect(manifest).toMatchObject({ name: "Hourfold", display: "standalone" });
  for (const icon of manifest.icons) {
    const response = await request.get(icon.src);
    expect(response.headers()["content-type"], icon.src).toBe("image/png");
  }
  const appleIcon = page.locator('link[rel="apple-touch-icon"]');
  const apple = await request.get((await appleIcon.getAttribute("href"))!);
  expect(apple.ok()).toBe(true);
});

test("an unknown address leads back to the first page", async ({ page }) => {
  const response = await page.goto("/nothing-here");
  expect(response?.status()).toBe(404);
  await page.getByRole("link", { name: "Go to Hourfold" }).click();
  await expect(page.getByRole("img", { name: "Hourfold" })).toBeVisible();
});

test("search engines are asked to stay away for now", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    "content",
    /noindex/,
  );
});
