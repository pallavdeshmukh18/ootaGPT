import { test, expect } from "@playwright/test";
test("landing preview, FAQ and workspace entry work", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "Full plates.",
  );
  await expect(page.locator(".landing-food img")).toBeVisible();
  expect(
    await page
      .locator(".landing-food img")
      .evaluate((image: HTMLImageElement) => image.naturalWidth),
  ).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Waste logs", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "A little attention to what’s left." }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Your pantry", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Good ingredients deserve a plan." }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Will it change my menu automatically?" })
    .click();
  await expect(
    page.getByRole("region", { name: "Will it change my menu automatically?" }),
  ).toContainText("Never.");
  await page.getByRole("link", { name: "Open dashboard" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "Your kitchen, at a glance.",
  );
  expect(errors).toEqual([]);
});
test("mobile navigation and reduced motion stay usable", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByRole("button", { name: "Open menu", exact: true }).click();
  await page.getByRole("link", { name: "How it works", exact: true }).click();
  await expect(page.locator("#how-it-works")).toBeInViewport();
  await expect(
    page.getByRole("button", { name: "Open menu", exact: true }),
  ).toHaveAttribute("aria-expanded", "false");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "/tmp/ootagpt-landing-mobile.png",
    fullPage: true,
  });
});
test("desktop landing has no horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/");
  await page.locator(".landing-food img").waitFor();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "/tmp/ootagpt-landing-desktop.png",
    fullPage: true,
  });
});
