import { beforeAll, afterAll, describe, it, expect } from "vitest";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";
import type { Express } from "express";
import { days } from "../validators/schemas.js";
let mongo: MongoMemoryServer, app: Express;
const log = {
  date: "2026-12-01",
  mealType: "Lunch",
  menuItems: ["Dal", "Rice"],
  studentCount: 100,
  foodPreparedKg: 50,
  plateWasteKg: 5,
  surplusWasteKg: 10,
  preparationWasteKg: 2,
};
beforeAll(async () => {
  mongo = await MongoMemoryServer.create({
    instance: { dbName: "ootagpt_test" },
  });
  process.env.MONGODB_URI = mongo.getUri();
  process.env.GROQ_API_KEY = "";
  process.env.GROQ_MODEL = "";
  app = (await import("../../../api/index.js")).default;
}, 120000);
afterAll(async () => {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});
describe("persisted API workflows through the serverless entry", () => {
  it("cold imports without listening or connecting", () => {
    expect(mongoose.connection.readyState).toBe(0);
    expect(typeof app).toBe("function");
  });
  it("returns JSON for unknown API paths with query strings", async () => {
    const r = await request(app).get("/api/not-a-route?from=2026-12-01");
    expect(r.status).toBe(404);
    expect(r.body).toEqual({ success: false, message: "Endpoint not found" });
    expect(mongoose.connection.readyState).toBe(0);
  });
  it("reports database health", async () => {
    expect((await request(app).get("/api/health")).status).toBe(200);
  });
  it("saves seven-day menu and retrieves it", async () => {
    const menu = {
      days: days.map((day) => ({
        day,
        breakfast: ["Poha"],
        lunch: ["Rice", "Dal"],
        snacks: ["Tea"],
        dinner: ["Chapati"],
      })),
    };
    expect((await request(app).put("/api/menu").send(menu)).status).toBe(200);
    expect((await request(app).get("/api/menu")).body.data.days).toHaveLength(
      7,
    );
  });
  it("rejects invalid log before persistence", async () => {
    expect(
      (
        await request(app)
          .post("/api/waste-logs")
          .send({ ...log, plateWasteKg: 60 })
      ).status,
    ).toBe(400);
  });
  it("rejects duplicate date + meal and supports partial edits", async () => {
    const create = await request(app).post("/api/waste-logs").send(log);
    expect(create.status).toBe(201);
    expect((await request(app).post("/api/waste-logs").send(log)).status).toBe(
      409,
    );
    const id = create.body.data._id;
    expect(
      (
        await request(app)
          .patch("/api/waste-logs/" + id)
          .send({ notes: "Updated" })
      ).body.data.notes,
    ).toBe("Updated");
    const list = await request(app).get(
      "/api/waste-logs?from=2026-12-01&to=2026-12-01&mealType=Lunch&page=1&limit=1",
    );
    expect(list.body.data.total).toBe(1);
    expect(
      (await request(app).get("/api/analytics/dashboard")).body.data
        .wastePercentage,
    ).toBe(30);
    expect((await request(app).delete("/api/waste-logs/" + id)).status).toBe(
      200,
    );
  });
  it("rejects case-insensitive duplicate ingredients, edits and deletes", async () => {
    const result = await request(app)
      .post("/api/inventory")
      .send({ name: "Rice", quantity: 50, unit: "kg" });
    expect(result.status).toBe(201);
    expect(
      (
        await request(app)
          .post("/api/inventory")
          .send({ name: " RICE ", quantity: 5, unit: "kg" })
      ).status,
    ).toBe(409);
    const id = result.body.data._id;
    expect(
      (
        await request(app)
          .patch("/api/inventory/" + id)
          .send({ quantity: 0, expiryDate: "" })
      ).status,
    ).toBe(200);
    expect(
      (await request(app).get("/api/inventory?search=rice")).body.data,
    ).toHaveLength(1);
    expect((await request(app).delete("/api/inventory/" + id)).status).toBe(
      200,
    );
  });
  it("guards object IDs and missing AI configuration", async () => {
    expect((await request(app).get("/api/waste-logs/bad-id")).status).toBe(400);
    expect(
      (await request(app).post("/api/recommendations/generate").send({}))
        .status,
    ).toBe(503);
    expect(
      (await request(app).get("/api/recommendations/latest")).body.data,
    ).toBeNull();
  });
  it("generates, validates and persists recommendations with a mocked provider", async () => {
    const { vi } = await import("vitest");
    const { env } = await import("../config/env.js");
    const { today, shiftDate } = await import("../services/analytics.js");
    const previous = { key: env.GROQ_API_KEY, model: env.GROQ_MODEL };
    env.GROQ_API_KEY = "test-key";
    env.GROQ_MODEL = "test-model";
    const suggestion = {
      summary: "Mocked, evidence-based suggestion",
      insights: [],
      recommendations: [],
      weeklyMenu: days.map((day) => ({
        day,
        breakfast: ["Idli"],
        lunch: ["Dal", "Rice"],
        snacks: ["Tea"],
        dinner: ["Chapati"],
        reason: "Variety",
      })),
      quantitySuggestions: [],
      suggestedPurchases: [],
    };
    const provider = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify(suggestion) } }],
        }),
      ),
    );
    const ids: string[] = [];
    try {
      for (let i = 0; i < 3; i++) {
        const r = await request(app)
          .post("/api/waste-logs")
          .send({ ...log, date: shiftDate(today(), -i) });
        expect(r.status).toBe(201);
        ids.push(r.body.data._id);
      }
      const generated = await request(app)
        .post("/api/recommendations/generate")
        .send({ expectedStudents: 100 });
      expect(generated.status).toBe(201);
      expect(generated.body.data.weeklyMenu).toHaveLength(7);
      expect(generated.body.data.analysisOverview).toMatchObject({
        recordCount: 3,
        averageStudents: 100,
        wastePercentage: 30,
        totalWasteKg: 51,
      });
      expect(generated.body.data.quantityComparisons[0]).toMatchObject({
        comparablePreparedKg: 50,
        recommendedCookedFoodKg: 36.75,
        adjustmentKg: -13.25,
      });
      expect(
        generated.body.data.quantitySuggestions[0].recommendedCookedFoodKg,
      ).toBe(36.75);
      expect(
        (await request(app).get("/api/recommendations/latest")).body.data._id,
      ).toBe(generated.body.data._id);
      expect(
        JSON.parse(provider.mock.calls[0][1]!.body as string).messages[1]
          .content,
      ).toContain("recordCount");
    } finally {
      provider.mockRestore();
      env.GROQ_API_KEY = previous.key;
      env.GROQ_MODEL = previous.model;
      for (const id of ids) await request(app).delete("/api/waste-logs/" + id);
    }
  });
  it("reuses compiled models when the module is loaded again", async () => {
    const { vi } = await import("vitest");
    const before = await import("../models/index.js");
    vi.resetModules();
    const after = await import("../models/index.js");
    expect(after.WasteLog).toBe(before.WasteLog);
    expect(after.WeeklyMenu).toBe(before.WeeklyMenu);
  });
  it("requires explicit confirmation before applying a saved AI menu", async () => {
    const { Recommendation } = await import("../models/index.js");
    const r = await Recommendation.create({
      summary: "Test suggestion",
      weeklyMenu: days.map((day) => ({
        day,
        breakfast: ["Idli"],
        lunch: ["Dal"],
        snacks: ["Tea"],
        dinner: ["Rice"],
        reason: "Test",
      })),
    });
    expect(
      (
        await request(app)
          .post("/api/recommendations/" + r.id + "/apply")
          .send({})
      ).status,
    ).toBe(400);
    expect(
      (
        await request(app)
          .post("/api/recommendations/" + r.id + "/apply")
          .send({ confirmed: true })
      ).status,
    ).toBe(200);
    expect(
      (await request(app).get("/api/menu")).body.data.days[0].breakfast,
    ).toEqual(["Idli"]);
  });
});
