import { describe, it, expect, vi } from "vitest";
import request from "supertest";
vi.mock("../config/database.js", async () => {
  const { ServiceError } = await import("../utils/errors.js");
  return {
    connectDatabase: vi
      .fn()
      .mockRejectedValue(
        new ServiceError(
          503,
          "Database is unavailable. Check MongoDB Atlas connectivity and MONGODB_URI.",
        ),
      ),
  };
});
import app from "../../../api/index.js";
import { connectDatabase } from "../config/database.js";
describe("serverless failure boundaries", () => {
  it("does not connect when the entry is imported", () =>
    expect(connectDatabase).not.toHaveBeenCalled());
  it("returns a JSON 404 for unknown endpoints without needing a DB", async () => {
    const r = await request(app).get("/api/missing?query=kept");
    expect(r.status).toBe(404);
    expect(r.type).toBe("application/json");
    expect(r.body.success).toBe(false);
    expect(connectDatabase).not.toHaveBeenCalled();
  });
  it("reports database failure from health without exposing internals", async () => {
    const r = await request(app).get("/api/health");
    expect(r.status).toBe(503);
    expect(r.body.data.database).toBe("disconnected");
    expect(r.body.message).toContain("Database is unavailable");
    expect(r.body.stack).toBeUndefined();
  });
  it("fails DB routes promptly with a structured service error", async () => {
    const r = await request(app).get("/api/menu");
    expect(r.status).toBe(503);
    expect(r.body.success).toBe(false);
    expect(r.body.message).toContain("Database is unavailable");
  });
});
