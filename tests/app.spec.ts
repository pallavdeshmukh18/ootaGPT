import { test, expect } from "@playwright/test";
test("dashboard, saved timetable, inventory and waste log workflows", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/dashboard");
  await expect(
    page.getByText("Total recorded waste", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Student-meals served", { exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Weekly Menu", exact: true }).click();
  await expect(
    page.getByLabel("Monday Breakfast dishes, comma separated"),
  ).toBeVisible();
  const dish = page.getByLabel("Monday Breakfast dishes, comma separated");
  const original = await dish.inputValue();
  await dish.fill(original + ", Test fruit");
  await page.getByRole("button", { name: "Save timetable" }).click();
  await expect(
    page.getByText("Weekly menu saved", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(dish).toHaveValue(original + ", Test fruit");
  await dish.fill(original);
  await page.getByRole("button", { name: "Save timetable" }).click();
  await page
    .getByRole("link", { name: "Grocery Inventory", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Add ingredient", exact: true })
    .click();
  await page
    .getByLabel("Ingredient name", { exact: true })
    .fill("Browser test ingredient");
  await page.getByLabel("Available quantity", { exact: true }).fill("3");
  await page
    .getByRole("button", { name: "Save ingredient", exact: true })
    .click();
  await expect(
    page.getByRole("cell", { name: "Browser test ingredient", exact: true }),
  ).toBeVisible();
  await page
    .getByLabel("Remove Browser test ingredient", { exact: true })
    .click();
  await page.getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(
    page.getByRole("cell", { name: "Browser test ingredient", exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole("link", { name: "Daily Waste Log", exact: true })
    .click();
  await page.getByRole("button", { name: "Log a meal", exact: true }).click();
  await page.getByLabel("Date", { exact: true }).fill("2030-01-01");
  await page.getByLabel("Students served", { exact: true }).fill("100");
  await page
    .getByLabel("Cooked food prepared (kg)", { exact: true })
    .fill("50");
  await page.getByLabel("Plate waste (kg)", { exact: true }).fill("2");
  await page.getByLabel("Surplus waste (kg)", { exact: true }).fill("3");
  await page.getByLabel("Preparation waste (kg)", { exact: true }).fill("1");
  await page
    .getByRole("button", { name: "Save meal log", exact: true })
    .click();
  await expect(
    page.getByRole("cell", { name: "2030-01-01", exact: true }),
  ).toBeVisible();
  const row = page.getByRole("row").filter({
    has: page.getByRole("cell", { name: "2030-01-01", exact: true }),
  });
  await row.getByLabel("Delete log", { exact: true }).click();
  await page.getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(
    page.getByRole("cell", { name: "2030-01-01", exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole("link", { name: "AI Recommendations", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Generate recommendations", exact: true })
    .click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Configure GROQ_API_KEY" }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});
test("mobile drawer and dashboard fit the viewport", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await expect(
    page.getByText("Total recorded waste", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Open navigation", exact: true })
    .click();
  await page.getByRole("link", { name: "Weekly Menu", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "A week of good food" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});
