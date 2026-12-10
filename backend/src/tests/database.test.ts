import { beforeEach, describe, it, expect, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  mongoose: { connection: { readyState: 0 }, connect: vi.fn() },
  init: vi.fn().mockResolvedValue(undefined),
  env: { MONGODB_URI: "mongodb://test/ootagpt_test" },
}));
vi.mock("mongoose", () => ({ default: mocks.mongoose }));
vi.mock("../config/env.js", () => ({ env: mocks.env }));
vi.mock("../models/index.js", () => ({
  WeeklyMenu: { init: mocks.init },
  WasteLog: { init: mocks.init },
  InventoryItem: { init: mocks.init },
  Recommendation: { init: mocks.init },
}));
import { connectDatabase } from "../config/database.js";
beforeEach(() => {
  const cache = (globalThis as any).__ootaMongo;
  cache.connection = null;
  cache.promise = null;
  mocks.mongoose.connection.readyState = 0;
  mocks.env.MONGODB_URI = "mongodb://test/ootagpt_test";
  mocks.mongoose.connect.mockReset();
  mocks.init.mockClear();
  mocks.mongoose.connect.mockImplementation(async () => {
    mocks.mongoose.connection.readyState = 1;
    return mocks.mongoose;
  });
});
describe("serverless connection cache", () => {
  it("shares a pending connection across simultaneous cold requests", async () => {
    let resolve!: (v: any) => void;
    mocks.mongoose.connect.mockImplementation(
      () =>
        new Promise((r) => {
          resolve = r;
        }),
    );
    const a = connectDatabase(),
      b = connectDatabase();
    await Promise.resolve();
    expect(mocks.mongoose.connect).toHaveBeenCalledTimes(1);
    mocks.mongoose.connection.readyState = 1;
    resolve(mocks.mongoose);
    expect(await a).toBe(await b);
    expect(mocks.init).toHaveBeenCalledTimes(4);
  });
  it("reuses a warm pool and does not reinitialise indexes", async () => {
    await connectDatabase();
    await connectDatabase();
    expect(mocks.mongoose.connect).toHaveBeenCalledTimes(1);
    expect(mocks.init).toHaveBeenCalledTimes(4);
    expect(mocks.mongoose.connect.mock.calls[0][1]).toMatchObject({
      maxPoolSize: 5,
      minPoolSize: 0,
      serverSelectionTimeoutMS: 5000,
    });
  });
  it("clears failed promises so a later invocation can retry", async () => {
    mocks.mongoose.connect.mockRejectedValueOnce(
      new Error("secret connection details"),
    );
    await expect(connectDatabase()).rejects.toThrow("Database is unavailable");
    expect((globalThis as any).__ootaMongo.promise).toBeNull();
    await expect(connectDatabase()).resolves.toBe(mocks.mongoose);
    expect(mocks.mongoose.connect).toHaveBeenCalledTimes(2);
  });
  it("also clears synchronously failed connection attempts", async () => {
    mocks.mongoose.connect.mockImplementationOnce(() => {
      throw new Error("invalid URI");
    });
    await expect(connectDatabase()).rejects.toThrow("Database is unavailable");
    await expect(connectDatabase()).resolves.toBe(mocks.mongoose);
  });
  it("opens a new connection after a disconnected warm instance", async () => {
    await connectDatabase();
    mocks.mongoose.connection.readyState = 0;
    await connectDatabase();
    expect(mocks.mongoose.connect).toHaveBeenCalledTimes(2);
  });
  it("reports missing configuration safely without contacting MongoDB", async () => {
    mocks.env.MONGODB_URI = "";
    await expect(connectDatabase()).rejects.toThrow("Set MONGODB_URI");
    expect(mocks.mongoose.connect).not.toHaveBeenCalled();
  });
});
