import {
  beforeAll,
  beforeEach,
  afterAll,
  afterEach,
  describe,
  it,
  expect,
  vi,
} from "vitest";
const gemini = vi.hoisted(() => ({ generate: vi.fn() }));
vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    models = { generateContent: gemini.generate };
  },
}));
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";
import type { Express } from "express";
import { days } from "../validators/schemas.js";
let mongo: MongoMemoryServer,
  app: Express,
  models: typeof import("../models/index.js"),
  env: (typeof import("../config/env.js"))["env"],
  provider: ReturnType<typeof vi.spyOn>;
let ip = 1;
const week = days.map((day) => ({
  day,
  breakfast: ["Poha", "Tea"],
  lunch: ["Dal", "Rice"],
  snacks: ["Tea"],
  dinner: ["Rice"],
}));
const proposed = structuredClone(week);
proposed[0].breakfast = ["Idli", "Sambar"];
const output = {
  summary: "Practical weekly plan; no historical waste data was available.",
  weeklyMenu: proposed,
  changes: [
    {
      day: "Monday",
      mealType: "Breakfast",
      previousMenu: ["Poha", "Tea"],
      suggestedMenu: ["Idli", "Sambar"],
      reason: "Adds the requested South Indian breakfast.",
    },
  ],
  suggestedPurchases: [
    { ingredient: "Urad dal", reason: "May be needed for the proposed idli." },
  ],
  unmetConstraints: [],
};
const json = (data: unknown) =>
  new Response(
    JSON.stringify({
      choices: [{ message: { content: JSON.stringify(data) } }],
    }),
  );
const post = (url: string) =>
  request(app).post(url).set("X-Forwarded-For", `10.5.0.${ip++}`);
beforeAll(async () => {
  mongo = await MongoMemoryServer.create({
    instance: { dbName: "ootagpt_schedule_test" },
  });
  process.env.MONGODB_URI = mongo.getUri();
  process.env.GROQ_API_KEY = "test-key";
  process.env.GROQ_MODEL = "test-model";
  process.env.VERCEL = "1";
  app = (await import("../../../api/index.js")).default;
  env = (await import("../config/env.js")).env;
  models = await import("../models/index.js");
  await request(app).get("/api/health");
}, 120000);
beforeEach(async () => {
  await Promise.all([
    models.Recommendation.deleteMany({}),
    models.WasteLog.deleteMany({}),
    models.InventoryItem.deleteMany({}),
  ]);
  await models.WeeklyMenu.findByIdAndUpdate(
    "active",
    { days: week },
    { upsert: true },
  );
  env.GROQ_API_KEY = "test-key";
  env.GROQ_MODEL = "test-model";
  env.GEMINI_API_KEY = "";
  env.GEMINI_MODEL = "";
  gemini.generate.mockReset();
  provider = vi
    .spyOn(globalThis, "fetch")
    .mockImplementation(async () => json(output));
});
afterEach(() => provider.mockRestore());
afterAll(async () => {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});
describe("persisted independent schedule workflow", () => {
  it("generates without insights, persists a snapshot, and leaves the active menu untouched", async () => {
    const r = await post("/api/recommendations/schedule/generate").send({
      additionalInstructions: "More South Indian breakfasts",
      expectedStudents: 200,
    });
    expect(r.status).toBe(201);
    expect(r.body.data).toMatchObject({
      generationType: "schedule",
      modifiedMeals: 1,
      unchangedMeals: 27,
      additionalInstructions: "More South Indian breakfasts",
      expectedStudents: 200,
    });
    expect(r.body.data.activeMenuSnapshot[0].breakfast).toEqual([
      "Poha",
      "Tea",
    ]);
    expect(
      (await request(app).get("/api/menu")).body.data.days[0].breakfast,
    ).toEqual(["Poha", "Tea"]);
    expect(
      (await request(app).get("/api/recommendations/latest")).body.data,
    ).toBeNull();
    expect(
      (await request(app).get("/api/recommendations/schedule/latest")).body.data
        ._id,
    ).toBe(r.body.data._id);
    expect(r.body.data.dataRange.recordCount).toBe(0);
  });
  it("revises the saved proposal while retaining the active menu context", async () => {
    const first = await post("/api/recommendations/schedule/generate").send({
      additionalInstructions: "Add idli.",
    });
    const revision = structuredClone(output);
    revision.weeklyMenu[0].dinner = ["Khichdi"];
    revision.changes = [
      {
        day: "Monday",
        mealType: "Dinner",
        previousMenu: ["Rice"],
        suggestedMenu: ["Khichdi"],
        reason: "Honours the revised dinner preference.",
      },
    ];
    provider.mockImplementation(async () => json(revision));
    const r = await post("/api/recommendations/schedule/generate").send({
      previousScheduleId: first.body.data._id,
      additionalInstructions: "Keep idli, use khichdi for dinner.",
    });
    expect(r.status).toBe(201);
    expect(r.body.data).toMatchObject({
      previousScheduleId: first.body.data._id,
      modifiedMeals: 2,
      unchangedMeals: 26,
    });
    const payload = JSON.parse(
      JSON.parse(provider.mock.calls.at(-1)![1]!.body as string).messages[1]
        .content,
    );
    expect(payload.previousSchedule[0].breakfast).toEqual(["Idli", "Sambar"]);
    expect(payload.currentMenu[0].breakfast).toEqual(["Poha", "Tea"]);
    expect(payload.additionalInstructions).toBe(
      "Keep idli, use khichdi for dinner.",
    );
    expect(payload.previousScheduleId).toBeUndefined();
    expect(
      (await request(app).get("/api/menu")).body.data.days[0].dinner,
    ).toEqual(["Rice"]);
  });
  it("excludes expired stock and includes current quantities and expiry dates", async () => {
    const { today, shiftDate } = await import("../services/analytics.js");
    await models.InventoryItem.create([
      {
        name: "ExpiredPaneer",
        normalizedName: "expiredpaneer",
        quantity: 4,
        unit: "kg",
        expiryDate: shiftDate(today(), -1),
      },
      {
        name: "Potatoes",
        normalizedName: "potatoes",
        quantity: 12,
        unit: "kg",
        expiryDate: shiftDate(today(), 2),
      },
    ]);
    await post("/api/recommendations/schedule/generate").send({});
    const payload = JSON.parse(
      JSON.parse(provider.mock.calls[0][1]!.body as string).messages[1].content,
    );
    expect(payload.inventory.map((i: any) => i.name)).toEqual(["Potatoes"]);
    expect(payload.inventory[0]).toMatchObject({
      quantity: 12,
      unit: "kg",
      expiryDate: shiftDate(today(), 2),
    });
    expect(payload.excludedExpiredItems).toBe(1);
  });
  it("requires confirmation to apply and preserves historical waste snapshots", async () => {
    const waste = await models.WasteLog.create({
      date: "2026-12-01",
      mealType: "Breakfast",
      menuItems: ["Poha", "Tea"],
      studentCount: 100,
      foodPreparedKg: 25,
      plateWasteKg: 1,
      surplusWasteKg: 2,
      preparationWasteKg: 1,
    });
    const r = await post("/api/recommendations/schedule/generate").send({});
    const id = r.body.data._id;
    expect(
      (await post(`/api/recommendations/schedule/${id}/apply`).send({})).status,
    ).toBe(400);
    expect(
      (await request(app).get("/api/menu")).body.data.days[0].breakfast,
    ).toEqual(["Poha", "Tea"]);
    expect(
      (
        await post(`/api/recommendations/schedule/${id}/apply`).send({
          confirmed: true,
        })
      ).status,
    ).toBe(200);
    expect(
      (await request(app).get("/api/menu")).body.data.days[0].breakfast,
    ).toEqual(["Idli", "Sambar"]);
    expect((await models.WasteLog.findById(waste._id))!.menuItems).toEqual([
      "Poha",
      "Tea",
    ]);
  });
  it("preserves a successful schedule after invalid or timed-out regeneration", async () => {
    const first = await post("/api/recommendations/schedule/generate").send({});
    provider.mockImplementation(async () =>
      json({ ...output, weeklyMenu: week.slice(1) }),
    );
    expect(
      (
        await post("/api/recommendations/schedule/generate").send({
          previousScheduleId: first.body.data._id,
        })
      ).status,
    ).toBe(502);
    expect(
      (await request(app).get("/api/recommendations/schedule/latest")).body.data
        ._id,
    ).toBe(first.body.data._id);
    expect(
      await models.Recommendation.countDocuments({
        generationType: "schedule",
      }),
    ).toBe(1);
    provider.mockRejectedValue(new Error("private provider timeout"));
    expect(
      (
        await post("/api/recommendations/schedule/generate").send({
          previousScheduleId: first.body.data._id,
        })
      ).status,
    ).toBe(504);
    expect(
      (await request(app).get("/api/recommendations/schedule/latest")).body.data
        ._id,
    ).toBe(first.body.data._id);
  });
  it("validates previous IDs and rejects non-schedule or corrupted records", async () => {
    expect(
      (
        await post("/api/recommendations/schedule/generate").send({
          previousScheduleId: "bad",
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await post("/api/recommendations/schedule/generate").send({
          previousScheduleId: new mongoose.Types.ObjectId().toString(),
        })
      ).status,
    ).toBe(404);
    const old = await models.Recommendation.create({
      summary: "Old insight",
      weeklyMenu: week,
    });
    expect(
      (
        await post("/api/recommendations/schedule/generate").send({
          previousScheduleId: old.id,
        })
      ).status,
    ).toBe(404);
    const bad = await models.Recommendation.create({
      generationType: "schedule",
      summary: "Invalid saved menu",
      weeklyMenu: week.slice(1),
      changes: [],
      suggestedPurchases: [],
      unmetConstraints: [],
    });
    expect(
      (
        await post("/api/recommendations/schedule/generate").send({
          previousScheduleId: bad.id,
        })
      ).status,
    ).toBe(409);
    expect(provider).not.toHaveBeenCalled();
  });
  it("works without a current menu, waste records or inventory", async () => {
    await models.WeeklyMenu.deleteMany({});
    const r = await post("/api/recommendations/schedule/generate").send({});
    expect(r.status).toBe(201);
    expect(r.body.data).toMatchObject({
      modifiedMeals: 28,
      unchangedMeals: 0,
      activeMenuSnapshot: [],
    });
    expect(
      r.body.data.changes.every((c: any) => c.previousMenu.length === 0),
    ).toBe(true);
    const payload = JSON.parse(
      JSON.parse(provider.mock.calls[0][1]!.body as string).messages[1].content,
    );
    expect(payload.currentMenu).toBeNull();
    expect(payload.quantityHeuristic).toEqual([]);
    expect(payload.statistics.recordCount).toBe(0);
  });
  it("keeps legacy recommendations readable and separate from schedules", async () => {
    const legacy = await models.Recommendation.collection.insertOne({
      summary: "Legacy saved analysis",
      insights: [
        {
          title: "Earlier finding",
          description: "Saved evidence",
          category: "menu",
        },
      ],
      recommendations: [],
      weeklyMenu: week,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    await post("/api/recommendations/schedule/generate").send({});
    expect(
      (await request(app).get("/api/recommendations/latest")).body.data._id,
    ).toBe(legacy.insertedId.toString());
    expect(
      (await request(app).get("/api/analytics/dashboard")).body.data
        .latestRecommendation._id,
    ).toBe(legacy.insertedId.toString());
    expect(
      (
        await post(`/api/recommendations/${legacy.insertedId}/apply`).send({
          confirmed: true,
        })
      ).status,
    ).toBe(200);
  });
  it("rejects concurrent duplicate generations in this instance", async () => {
    let finish!: (response: Response) => void;
    provider.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const first = post("/api/recommendations/schedule/generate")
      .send({})
      .then((r) => r);
    await vi.waitFor(() => expect(provider).toHaveBeenCalledTimes(1));
    expect(
      (await post("/api/recommendations/schedule/generate").send({})).status,
    ).toBe(409);
    finish(json(output));
    expect((await first).status).toBe(201);
  });
  it("fails safely when Groq credentials are missing", async () => {
    env.GROQ_API_KEY = "";
    const r = await post("/api/recommendations/schedule/generate").send({});
    expect(r.status).toBe(503);
    expect(r.body.message).toContain("Configure GROQ_API_KEY");
    expect(await models.Recommendation.countDocuments()).toBe(0);
  });
});

describe("fallback persistence boundaries", () => {
  const configure = () => {
    env.GEMINI_API_KEY = "test-gemini";
    env.GEMINI_MODEL = "gemini-3.5-flash-lite";
    provider.mockImplementation(async () => new Response("", { status: 429 }));
  };
  it("persists exactly one schedule with the actual successful provider and model", async () => {
    configure();
    gemini.generate.mockResolvedValue({ text: JSON.stringify(output) });
    const result = await post("/api/recommendations/schedule/generate").send(
      {},
    );
    expect(result.status).toBe(201);
    expect(result.body.data).toMatchObject({
      provider: "gemini",
      model: env.GEMINI_MODEL,
    });
    expect(await models.Recommendation.countDocuments()).toBe(1);
    expect(provider).toHaveBeenCalledTimes(1);
    expect(gemini.generate).toHaveBeenCalledTimes(1);
    expect(
      (await request(app).get("/api/recommendations/schedule/latest")).body.data
        .provider,
    ).toBe("gemini");
    const revision = await post("/api/recommendations/schedule/generate").send({
      previousScheduleId: result.body.data._id,
      additionalInstructions: "More variety",
    });
    expect(revision.status).toBe(201);
    expect(revision.body.data.previousScheduleId).toBe(result.body.data._id);
    expect(revision.body.data.provider).toBe("gemini");
    expect(await models.Recommendation.countDocuments()).toBe(2);
  });
  it("persists one insight fallback result without changing the active menu", async () => {
    configure();
    gemini.generate.mockResolvedValue({
      text: JSON.stringify({
        summary: "Synthetic insights",
        insights: [],
        recommendations: [],
        weeklyMenu: week.map((d) => ({ ...d, reason: "Variety" })),
        quantitySuggestions: [],
        suggestedPurchases: [],
      }),
    });
    const result = await post("/api/recommendations/generate").send({});
    expect(result.status).toBe(201);
    expect(result.body.data).toMatchObject({
      provider: "gemini",
      model: env.GEMINI_MODEL,
      generationType: "insights",
    });
    expect(await models.Recommendation.countDocuments()).toBe(1);
    expect(
      (await models.WeeklyMenu.findById("active"))?.days[0].breakfast,
    ).toEqual(week[0].breakfast);
  });
  it("preserves the previous result after both providers fail", async () => {
    const saved = await post("/api/recommendations/schedule/generate").send({});
    configure();
    gemini.generate.mockRejectedValue({ status: 429 });
    const failed = await post("/api/recommendations/schedule/generate").send({
      previousScheduleId: saved.body.data._id,
    });
    expect(failed.status).toBe(503);
    expect(failed.body.message).toBe(
      "AI services are temporarily unavailable. Please try again later.",
    );
    expect(await models.Recommendation.countDocuments()).toBe(1);
    expect(
      (await request(app).get("/api/recommendations/schedule/latest")).body.data
        ._id,
    ).toBe(saved.body.data._id);
  });
  it("never saves schema-invalid fallback output", async () => {
    configure();
    gemini.generate.mockResolvedValue({ text: "{}" });
    expect(
      (await post("/api/recommendations/schedule/generate").send({})).status,
    ).toBe(503);
    expect(await models.Recommendation.countDocuments()).toBe(0);
  });
  it("does not call either provider for invalid application input", async () => {
    configure();
    expect(
      (
        await post("/api/recommendations/schedule/generate").send({
          expectedStudents: -1,
        })
      ).status,
    ).toBe(400);
    expect(provider).not.toHaveBeenCalled();
    expect(gemini.generate).not.toHaveBeenCalled();
  });
  it("does not fall back when saving the validated result fails", async () => {
    configure();
    provider.mockImplementation(async () => json(output));
    const save = vi
      .spyOn(models.Recommendation, "create")
      .mockRejectedValueOnce(new Error("synthetic database failure"));
    try {
      expect(
        (await post("/api/recommendations/schedule/generate").send({})).status,
      ).toBe(500);
      expect(gemini.generate).not.toHaveBeenCalled();
      expect(await models.Recommendation.countDocuments()).toBe(0);
    } finally {
      save.mockRestore();
    }
  });
});
