import { recommendationContext } from "../services/recommendation-context.js";
import { describe, it, expect, vi, beforeAll } from "vitest";
import {
  analytics,
  quantities,
  normalizeMenu,
  expiryStatus,
} from "../services/analytics.js";
import {
  wasteSchema,
  recommendationSchema,
  weekSchema,
  days,
  type Waste,
} from "../validators/schemas.js";
const log: Waste = {
  date: "2026-12-01",
  mealType: "Lunch",
  menuItems: ["Rice", " Dal "],
  studentCount: 100,
  foodPreparedKg: 50,
  plateWasteKg: 5,
  surplusWasteKg: 10,
  preparationWasteKg: 2,
};
const week = days.map((day) => ({
  day,
  breakfast: ["Poha"],
  lunch: ["Dal"],
  snacks: ["Tea"],
  dinner: ["Rice"],
  reason: "Variety",
}));
const advice = {
  summary: "Suggestions",
  insights: [],
  recommendations: [],
  weeklyMenu: week,
  quantitySuggestions: [],
  suggestedPurchases: [],
};
describe("waste validation", () => {
  it("accepts valid meal and separate preparation waste", () => {
    expect(
      wasteSchema.safeParse({ ...log, preparationWasteKg: 100 }).success,
    ).toBe(true);
  });
  it.each([
    { studentCount: 0 },
    { studentCount: 2.5 },
    { foodPreparedKg: 0 },
    { plateWasteKg: -1 },
    { surplusWasteKg: 46 },
    { date: "2026-02-30" },
  ])("rejects invalid input %o", (change) =>
    expect(wasteSchema.safeParse({ ...log, ...change }).success).toBe(false),
  );
});
describe("deterministic analytics", () => {
  it("calculates waste, consumption and per-student metrics", () => {
    const a = analytics([log]);
    expect(a.totalWaste).toBe(17);
    expect(a.cookedFoodWaste).toBe(15);
    expect(a.wastePercentage).toBe(30);
    expect(a.consumed).toBe(35);
    expect(a.wastePerStudent).toBe(0.15);
    expect(a.consumedPerStudent).toBe(0.35);
  });
  it("uses weighted aggregate ratios", () => {
    const a = analytics([
      log,
      { ...log, foodPreparedKg: 150, plateWasteKg: 5, surplusWasteKg: 0 },
    ]);
    expect(a.wastePercentage).toBe(10);
    expect(a.students).toBe(200);
    expect(a.byMeal[0].count).toBe(2);
  });
  it("handles empty datasets", () => {
    const a = analytics([]);
    expect(a.wastePercentage).toBe(0);
    expect(a.lowest).toBeNull();
    expect(a.averageStudents).toBe(0);
    expect(a.daily).toEqual([]);
  });
  it("normalises menu order, spacing and case", () => {
    expect(normalizeMenu([" RICE ", "Toor   Dal"])).toBe(
      normalizeMenu(["toor dal", "rice"]),
    );
    expect(
      analytics([log, { ...log, menuItems: ["dal", "rice"] }]).combinations,
    ).toHaveLength(1);
  });
  it("groups trends and meal types", () => {
    const a = analytics([
      log,
      { ...log, date: "2026-12-02", mealType: "Dinner" },
    ]);
    expect(a.daily).toHaveLength(2);
    expect(a.byMeal).toHaveLength(2);
  });
  it("requires sufficient records and applies configurable buffer", () => {
    expect(quantities([log, log])).toEqual([]);
    expect(quantities([log, log, log], 200)[0].recommendedCookedFoodKg).toBe(
      73.5,
    );
    expect(
      quantities([log, log, log], 200, 10)[0].recommendedCookedFoodKg,
    ).toBe(77);
  });
  it("uses historical attendance when omitted", () => {
    expect(quantities([log, log, log])[0].expectedStudents).toBe(100);
  });
  it("checks expiry boundaries", () => {
    expect(
      expiryStatus({ quantity: 2, expiryDate: "2026-12-01" }, "2026-12-02"),
    ).toBe("expired");
    expect(
      expiryStatus({ quantity: 2, expiryDate: "2026-12-05" }, "2026-12-02"),
    ).toBe("expiring soon");
    expect(
      expiryStatus({ quantity: 2, expiryDate: "2026-12-06" }, "2026-12-02"),
    ).toBe("available");
    expect(expiryStatus({ quantity: 0 }, "2026-12-02")).toBe("out of stock");
  });
});
describe("compact recommendation evidence", () => {
  it("retains trends and calculations without database metadata or private notes", () => {
    const context = recommendationContext(
      {
        days: [
          {
            day: "Monday",
            breakfast: ["Poha"],
            _id: "metadata",
            createdAt: "timestamp",
          },
        ],
      },
      [
        {
          name: "Rice",
          quantity: 10,
          unit: "kg",
          notes: "private inventory note",
        },
      ],
      [{ ...log, notes: "private meal note" }],
      { expectedStudents: 100 },
      5,
      { from: "2026-12-01", to: "2026-12-30" },
    );
    expect(JSON.stringify(context)).not.toContain("private");
    expect(JSON.stringify(context)).not.toContain("metadata");
    expect(context.statistics.recordCount).toBe(1);
    expect(context.statistics.cookedFoodConsumedKg).toBe(35);
    expect(context.statistics.dailyTrends[0].plate).toBe(5);
    expect(context.statistics.byMeal[0].consumedPerStudentKg).toBe(0.35);
    expect(context.currentMenu[0].breakfast).toEqual(["Poha"]);
  });
});
describe("AI schema", () => {
  it("accepts complete structured response", () =>
    expect(recommendationSchema.safeParse(advice).success).toBe(true));
  it("rejects duplicate and missing days", () => {
    expect(weekSchema.safeParse([...week.slice(0, 6), week[0]]).success).toBe(
      false,
    );
    expect(
      recommendationSchema.safeParse({ ...advice, weeklyMenu: week.slice(1) })
        .success,
    ).toBe(false);
  });
  it("rejects invalid priority and quantities", () => {
    expect(
      recommendationSchema.safeParse({
        ...advice,
        recommendations: [
          {
            title: "x",
            description: "x",
            reason: "x",
            category: "general",
            priority: "urgent",
          },
        ],
      }).success,
    ).toBe(false);
  });
});
describe("provider handling with mocks", () => {
  beforeAll(() => {
    process.env.MONGODB_URI = "mongodb://localhost:27017/ootagpt_test";
    process.env.GROQ_API_KEY = "test-key";
    process.env.GROQ_MODEL = "test-model";
  });
  it("retries invalid JSON once", async () => {
    const { generateAI } = await import("../services/ai.js");
    const mock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ choices: [{ message: { content: "invalid" } }] }),
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: JSON.stringify(advice) } }],
          }),
        ),
      );
    expect((await generateAI({}, mock)).weeklyMenu).toHaveLength(7);
    expect(mock).toHaveBeenCalledTimes(2);
  });
  it("rejects invalid output after two attempts", async () => {
    const { generateAI } = await import("../services/ai.js");
    const mock = vi
      .fn()
      .mockImplementation(
        async () =>
          new Response(
            JSON.stringify({ choices: [{ message: { content: "{}" } }] }),
          ),
      );
    await expect(generateAI({}, mock)).rejects.toThrow(
      "invalid response twice",
    );
    expect(mock).toHaveBeenCalledTimes(2);
  });
  it("maps rate limits safely", async () => {
    const { generateAI } = await import("../services/ai.js");
    await expect(
      generateAI(
        {},
        vi.fn().mockResolvedValue(new Response("secret", { status: 429 })),
      ),
    ).rejects.toThrow("rate limit");
  });
  it("retries provider-side JSON validation errors once", async () => {
    const { generateAI } = await import("../services/ai.js");
    const mock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: "json_validate_failed",
              message: "private failed output",
            },
          }),
          { status: 400 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: JSON.stringify(advice) } }],
          }),
        ),
      );
    expect((await generateAI({}, mock)).weeklyMenu).toHaveLength(7);
    expect(mock).toHaveBeenCalledTimes(2);
    const sent = JSON.parse(mock.mock.calls[0][1].body);
    expect(sent.max_completion_tokens).toBe(4096);
    expect(sent.response_format.type).toBe("json_object");
  });
  it("does not endlessly retry provider-side invalid JSON", async () => {
    const { generateAI } = await import("../services/ai.js");
    const mock = vi
      .fn()
      .mockImplementation(
        async () =>
          new Response(
            JSON.stringify({ error: { code: "json_validate_failed" } }),
            { status: 400 },
          ),
      );
    await expect(generateAI({}, mock)).rejects.toThrow("after two attempts");
    expect(mock).toHaveBeenCalledTimes(2);
  });
  it.each([
    [401, undefined, "rejected the API key"],
    [403, undefined, "denied access"],
    [404, "model_not_found", "model is unavailable"],
    [400, "model_decommissioned", "model is unavailable"],
    [400, "context_length_exceeded", "request limit"],
    [503, undefined, "temporarily unavailable"],
  ])(
    "returns a safe actionable error for status %s",
    async (status, code, message) => {
      const { generateAI } = await import("../services/ai.js");
      const mock = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: { code, message: "SECRET provider output" },
          }),
          { status },
        ),
      );
      await expect(generateAI({}, mock)).rejects.toThrow(message as string);
      expect(mock).toHaveBeenCalledTimes(1);
    },
  );
  it("enforces the schema for supported GPT-OSS models", async () => {
    const { generateAI } = await import("../services/ai.js");
    const { env } = await import("../config/env.js");
    const original = env.GROQ_MODEL;
    env.GROQ_MODEL = "openai/gpt-oss-20b";
    try {
      const mock = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: JSON.stringify(advice) } }],
          }),
        ),
      );
      await generateAI({}, mock);
      const sent = JSON.parse(mock.mock.calls[0][1].body);
      expect(sent.response_format.type).toBe("json_schema");
      expect(sent.response_format.json_schema.strict).toBe(true);
      expect(sent.response_format.json_schema.schema.required).toContain(
        "weeklyMenu",
      );
      expect(sent.reasoning_effort).toBe("low");
    } finally {
      env.GROQ_MODEL = original;
    }
  });
  it("shares the timeout budget across retries", async () => {
    const { generateAI } = await import("../services/ai.js");
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(0);
    const timeout = vi
      .spyOn(AbortSignal, "timeout")
      .mockReturnValue(new AbortController().signal);
    try {
      const mock = vi
        .fn()
        .mockImplementationOnce(async () => {
          vi.setSystemTime(29000);
          return new Response(
            JSON.stringify({ choices: [{ message: { content: "{}" } }] }),
          );
        })
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              choices: [{ message: { content: JSON.stringify(advice) } }],
            }),
          ),
        );
      await generateAI({}, mock);
      expect(timeout).toHaveBeenNthCalledWith(1, 14000);
      expect(timeout).toHaveBeenNthCalledWith(2, 1000);
    } finally {
      timeout.mockRestore();
      vi.useRealTimers();
    }
  });
  it("does not retry after the total generation deadline", async () => {
    const { generateAI } = await import("../services/ai.js");
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(0);
    const timeout = vi
      .spyOn(AbortSignal, "timeout")
      .mockReturnValue(new AbortController().signal);
    try {
      const mock = vi.fn().mockImplementation(async () => {
        vi.setSystemTime(31000);
        return new Response(
          JSON.stringify({ choices: [{ message: { content: "{}" } }] }),
        );
      });
      await expect(generateAI({}, mock)).rejects.toThrow("timed out");
      expect(mock).toHaveBeenCalledTimes(1);
    } finally {
      timeout.mockRestore();
      vi.useRealTimers();
    }
  });
  it("handles network failure", async () => {
    const { generateAI } = await import("../services/ai.js");
    await expect(
      generateAI({}, vi.fn().mockRejectedValue(new Error("secret"))),
    ).rejects.toThrow("could not be reached");
  });
});
