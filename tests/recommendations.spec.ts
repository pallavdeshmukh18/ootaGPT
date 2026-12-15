import { test, expect, type Page } from "@playwright/test";
const weekdays = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];
const activeMenu = weekdays.map((day) => ({
  day,
  breakfast: ["Poha", "Tea"],
  lunch: ["Dal", "Rice"],
  snacks: ["Tea"],
  dinner: ["Rice"],
}));
function proposal(id = "111111111111111111111111") {
  const weeklyMenu = structuredClone(activeMenu);
  weeklyMenu[0].breakfast = ["Idli", "Sambar"];
  return {
    _id: id,
    generationType: "schedule",
    createdAt: "2026-12-15T10:00:00Z",
    model: "mock-model",
    weeklyMenu,
    activeMenuSnapshot: structuredClone(activeMenu),
    summary: "A synthetic test proposal using recorded menu preferences.",
    modifiedMeals: 1,
    unchangedMeals: 27,
    changes: [
      {
        day: "Monday",
        mealType: "Breakfast",
        previousMenu: ["Poha", "Tea"],
        suggestedMenu: ["Idli", "Sambar"],
        reason: "Requested South Indian breakfast.",
      },
    ],
    suggestedPurchases: [
      { ingredient: "Urad dal", reason: "May be needed for idli." },
    ],
    unmetConstraints: [] as string[],
    additionalInstructions: "",
    dataRange: { from: "2026-11-16", to: "2026-12-15", recordCount: 120 },
  };
}
const insight = {
  _id: "333333333333333333333333",
  createdAt: "2026-12-15T10:00:00Z",
  summary: "A concise synthetic test analysis.",
  analysisOverview: {
    from: "2026-11-16",
    to: "2026-12-15",
    recordCount: 120,
    averageStudents: 164,
    wastePercentage: 11.8,
    totalWasteKg: 913.3,
  },
  dataRange: { from: "2026-11-16", to: "2026-12-15", recordCount: 120 },
  keyFindings: [
    {
      title: "Review dinner surplus",
      description: "Dinner surplus averaged 8 kg across 30 recorded meals.",
      category: "surplus_waste",
    },
  ],
  insights: [],
  recommendations: [
    {
      title: "Prepare smaller dinner batches",
      description:
        "Start with the calculated 52.5 kg target for 150 students and monitor the next meal.",
      reason: "Comparable recorded preparation is 63.75 kg for 150 students.",
      priority: "high",
      category: "surplus_waste",
    },
  ],
  quantityComparisons: [
    {
      mealType: "Dinner",
      expectedStudents: 150,
      historicalAveragePreparedKg: 76.5,
      historicalAverageStudents: 180,
      comparablePreparedKg: 63.75,
      recommendedCookedFoodKg: 52.5,
      adjustmentKg: -11.25,
      records: 30,
      reason: "Historical consumption plus buffer.",
    },
  ],
  quantitySuggestions: [],
  inventoryOverview: {
    expiring: [
      { name: "Potatoes", quantity: 12, unit: "kg", expiryDate: "2026-12-17" },
    ],
    available: [{ name: "Rice", quantity: 50, unit: "kg", expiryDate: null }],
    outOfStock: [],
    expiredCount: 1,
  },
  suggestedPurchases: [],
  weeklyMenu: activeMenu,
};
async function fixtures(
  page: Page,
  { saved = null, analysis = null }: { saved: any; analysis: any } = {
    saved: null,
    analysis: null,
  },
) {
  const state = {
    schedule: saved,
    analysis,
    menu: structuredClone(activeMenu),
    requests: [] as any[],
    applyCount: 0,
    failNext: false,
    generations: 0,
  };
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname,
      method = route.request().method();
    const ok = (data: any) => route.fulfill({ json: { success: true, data } });
    if (path === "/api/menu") return ok({ days: state.menu });
    if (path === "/api/recommendations/latest") return ok(state.analysis);
    if (path === "/api/recommendations/schedule/latest")
      return ok(state.schedule);
    if (
      path === "/api/recommendations/schedule/generate" &&
      method === "POST"
    ) {
      const body = route.request().postDataJSON();
      state.requests.push(body);
      if (state.failNext) {
        state.failNext = false;
        return route.fulfill({
          status: 502,
          json: {
            success: false,
            message: "Synthetic provider failure. Previous schedule preserved.",
          },
        });
      }
      state.generations++;
      const next = proposal(
        state.generations === 1
          ? "111111111111111111111111"
          : "222222222222222222222222",
      );
      next.additionalInstructions = body.additionalInstructions;
      Object.assign(next, {
        expectedStudents: body.expectedStudents,
        previousScheduleId: body.previousScheduleId,
      });
      if (body.previousScheduleId) {
        next.weeklyMenu[0].dinner = ["Khichdi"];
        next.modifiedMeals = 2;
        next.unchangedMeals = 26;
        next.changes.push({
          day: "Monday",
          mealType: "Dinner",
          previousMenu: ["Rice"],
          suggestedMenu: ["Khichdi"],
          reason: "Requested lighter dinner.",
        });
      }
      state.schedule = next;
      await new Promise((r) => setTimeout(r, 100));
      return ok(next);
    }
    if (
      path.match(/^\/api\/recommendations\/schedule\/[^/]+\/apply$/) &&
      method === "POST"
    ) {
      expect(route.request().postDataJSON()).toEqual({ confirmed: true });
      state.applyCount++;
      state.menu = structuredClone(state.schedule.weeklyMenu);
      return ok({ days: state.menu });
    }
    if (path === "/api/recommendations/generate" && method === "POST") {
      state.analysis = insight;
      return ok(insight);
    }
    return route.continue();
  });
  return state;
}
test("schedule generation is independent, supports revision and survives refresh and failure", async ({
  page,
}) => {
  const state = await fixtures(page);
  await page.goto("/recommendations?tab=schedule");
  await page
    .getByRole("button", {
      name: "Include more South Indian breakfast options.",
      exact: true,
    })
    .click();
  await page.getByLabel("Expected students per meal (optional)").fill("200");
  await page
    .getByRole("button", { name: "Generate Schedule", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Planning all seven days…" }),
  ).toBeDisabled();
  await expect(
    page.getByRole("heading", { name: "Proposed Weekly Timetable" }),
  ).toBeVisible();
  expect(state.analysis).toBeNull();
  expect(state.requests[0].expectedStudents).toBe(200);
  await expect(page.locator("td[data-changed=true]")).toHaveCount(1);
  await page.getByLabel("Compare with active menu at generation").check();
  await expect(page.getByText("Was: Poha, Tea", { exact: true })).toBeVisible();
  await page
    .getByLabel("Additional instructions", { exact: true })
    .fill("Keep idli, use khichdi for dinner.");
  await page
    .getByRole("button", { name: "Regenerate Schedule", exact: true })
    .click();
  await expect(page.locator("td[data-changed=true]")).toHaveCount(2);
  expect(state.requests[1].previousScheduleId).toBe("111111111111111111111111");
  await page.reload();
  await expect(
    page.getByRole("tab", { name: "Generate Schedule", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
  await expect(
    page.getByLabel("Additional instructions", { exact: true }),
  ).toHaveValue("Keep idli, use khichdi for dinner.");
  await expect(page.locator("td[data-changed=true]")).toHaveCount(2);
  state.failNext = true;
  await page
    .getByLabel("Additional instructions", { exact: true })
    .fill("Keep the current proposal; make Sunday lunch special.");
  await page
    .getByRole("button", { name: "Regenerate Schedule", exact: true })
    .click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Synthetic provider failure" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Proposed Weekly Timetable" }),
  ).toBeVisible();
  await expect(page.locator("td[data-changed=true]")).toHaveCount(2);
  await expect(
    page.getByLabel("Additional instructions", { exact: true }),
  ).toHaveValue("Keep the current proposal; make Sunday lunch special.");
  expect(state.applyCount).toBe(0);
});
test("applying a schedule requires confirmation and updates the Weekly Menu page", async ({
  page,
}) => {
  const state = await fixtures(page, { saved: proposal(), analysis: null });
  await page.goto("/recommendations?tab=schedule");
  await page
    .getByRole("button", { name: "Apply Schedule", exact: true })
    .click();
  await expect(page.getByRole("alertdialog")).toBeVisible();
  expect(state.applyCount).toBe(0);
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  expect(state.applyCount).toBe(0);
  await page
    .getByRole("button", { name: "Apply Schedule", exact: true })
    .click();
  await page.getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Schedule applied", exact: true }),
  ).toBeDisabled();
  expect(state.applyCount).toBe(1);
  await page.getByRole("link", { name: "Weekly Menu", exact: true }).click();
  await expect(
    page.getByLabel("Monday Breakfast dishes, comma separated"),
  ).toHaveValue("Idli, Sambar");
});
test("insights show compact evidence, comparable quantities and stock without losing legacy results", async ({
  page,
}) => {
  const state = await fixtures(page, { saved: null, analysis: insight });
  await page.goto("/recommendations");
  for (const heading of [
    "Analysis Overview",
    "Key Findings",
    "Recommended Actions",
    "Recommended Cooking Quantities",
    "Inventory Recommendations",
  ])
    await expect(
      page.getByRole("heading", { name: heading, exact: true }),
    ).toBeVisible();
  await expect(
    page.getByText("Reduce 11.25 kg", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("12 kg", { exact: true })).toBeVisible();
  const legacy: any = structuredClone(insight);
  delete legacy.analysisOverview;
  delete legacy.quantityComparisons;
  delete legacy.inventoryOverview;
  legacy.keyFindings = [];
  legacy.insights = [
    {
      title: "Earlier saved finding",
      description: "Original saved evidence remains readable.",
      category: "menu",
    },
  ];
  legacy.quantitySuggestions = [
    {
      mealType: "Dinner",
      expectedStudents: 150,
      recommendedCookedFoodKg: 52.5,
      reason: "Saved heuristic.",
    },
  ];
  state.analysis = legacy;
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Earlier saved finding" }),
  ).toBeVisible();
  await expect(page.getByText(/Older saved analysis/)).toBeVisible();
  await expect(
    page.getByText(/older result has cooking suggestions/),
  ).toBeVisible();
});
test("mobile schedule is scrollable, keyboard tabs work, and missing-history/unmet instructions are explicit", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const saved = proposal();
  saved.dataRange.recordCount = 0;
  saved.unmetConstraints = ["Expired ingredients cannot be used."];
  await fixtures(page, { saved, analysis: null });
  await page.goto("/recommendations");
  await page.getByRole("tab", { name: "AI Insights", exact: true }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(
    page.getByRole("tab", { name: "Generate Schedule", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
  await expect(
    page.getByText(/not informed by historical waste records/),
  ).toBeVisible();
  await expect(
    page.getByText("Expired ingredients cannot be used.", { exact: true }),
  ).toBeVisible();
  expect(
    await page
      .locator(".ai-schedule-result .table-scroll")
      .evaluate((e) => e.scrollWidth > e.clientWidth),
  ).toBe(true);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "/tmp/ootagpt-schedule-mobile.png",
    fullPage: true,
  });
});
test("desktop insights and timetable preserve the workspace layout", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1100 });
  await fixtures(page, { saved: proposal(), analysis: insight });
  await page.goto("/recommendations");
  await expect(
    page.getByRole("heading", { name: "Analysis Overview" }),
  ).toBeVisible();
  await page.screenshot({
    path: "/tmp/ootagpt-insights-desktop.png",
    fullPage: true,
  });
  await page
    .getByRole("tab", { name: "Generate Schedule", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Proposed Weekly Timetable" }),
  ).toBeVisible();
  await page.screenshot({
    path: "/tmp/ootagpt-schedule-desktop.png",
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("a stale proposal can be compared with the latest active menu", async ({
  page,
}) => {
  const state = await fixtures(page, { saved: proposal(), analysis: null });
  state.menu[0].lunch = ["Chole"];
  await page.goto("/recommendations?tab=schedule");
  await expect(page.getByText(/active menu has changed since/)).toBeVisible();
  await page.getByLabel("Menu comparison baseline").selectOption("current");
  await page.getByLabel("Compare with current active menu").check();
  await expect(page.getByText("Was: Chole", { exact: true })).toBeVisible();
  await expect(page.locator("td[data-changed=true]")).toHaveCount(2);
  await expect(
    page.getByText("1 modified meals", { exact: true }),
  ).toBeVisible();
});
