import { test, expect } from "@playwright/test";
test("restyled dashboard keeps real analytics and date filters", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1100 });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const responsePromise = page.waitForResponse(
    (r) => r.url().includes("/analytics/dashboard") && r.status() === 200,
  );
  await page.goto("/dashboard");
  const response = await responsePromise;
  const { data } = await response.json();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Your kitchen, at a glance.",
  );
  const total = page.locator(".stats .stat").first();
  await expect(total.locator("strong")).toContainText(
    data.totalWaste.toLocaleString("en-IN", { maximumFractionDigits: 1 }),
  );
  await expect(page.locator(".recharts-area-area")).toBeVisible();
  await expect(page.locator(".recharts-pie-sector").first()).toBeVisible();
  const month = page.waitForResponse(
    (r) => r.url().includes("/analytics/dashboard?") && r.status() === 200,
  );
  await page.getByLabel("Date range").selectOption("30");
  await month;
  await expect(page.getByText(/Last 30 days · \d+ meal records/)).toBeVisible();
  const all = page.waitForResponse(
    (r) => r.url().endsWith("/analytics/dashboard") && r.status() === 200,
  );
  await page.getByLabel("Date range").selectOption("all");
  await all;
  await expect(
    page.getByText(/All recorded meals · \d+ meal records/),
  ).toBeVisible();
  await page.screenshot({
    path: "/tmp/ootagpt-workspace-desktop.png",
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(errors).toEqual([]);
});
test("mobile workspace navigation and all five pages remain reachable", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await expect(
    page.getByText("Total recorded waste", { exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: "/tmp/ootagpt-workspace-mobile.png",
    fullPage: true,
  });
  for (const [link, path] of [
    ["Weekly Menu", "menu"],
    ["Daily Waste Log", "waste-log"],
    ["Grocery Inventory", "inventory"],
    ["AI Recommendations", "recommendations"],
    ["Dashboard", "dashboard"],
  ]) {
    await page
      .getByRole("button", { name: "Open navigation", exact: true })
      .click();
    await page.getByRole("link", { name: link, exact: true }).click();
    await expect(page).toHaveURL(new RegExp("/" + path + "$"));
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
});
