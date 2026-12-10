import mongoose from "mongoose";
import { env } from "./env.js";
import {
  WeeklyMenu,
  WasteLog,
  InventoryItem,
  Recommendation,
} from "../models/index.js";
import { ServiceError } from "../utils/errors.js";
type Cache = {
  connection: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
};
const globalCache = globalThis as typeof globalThis & { __ootaMongo?: Cache };
const cache =
  globalCache.__ootaMongo ??
  (globalCache.__ootaMongo = { connection: null, promise: null });

export async function connectDatabase(): Promise<typeof mongoose> {
  if (cache.promise) return cache.promise;
  if (cache.connection && mongoose.connection.readyState === 1)
    return cache.connection;
  cache.connection = null;
  if (!env.MONGODB_URI)
    throw new ServiceError(
      503,
      "Database is not configured. Set MONGODB_URI on the backend.",
    );
  cache.promise = Promise.resolve().then(async () => {
    try {
      const connection =
        mongoose.connection.readyState === 1
          ? mongoose
          : await mongoose.connect(env.MONGODB_URI, {
              maxPoolSize: 5,
              minPoolSize: 0,
              maxIdleTimeMS: 30000,
              serverSelectionTimeoutMS: 5000,
              connectTimeoutMS: 5000,
              socketTimeoutMS: 10000,
            });
      // Initialise existing indexes once per warm instance; no syncIndexes/drop/migration.
      await Promise.all([
        WeeklyMenu.init(),
        WasteLog.init(),
        InventoryItem.init(),
        Recommendation.init(),
      ]);
      cache.connection = connection;
      return connection;
    } catch {
      cache.connection = null;
      throw new ServiceError(
        503,
        "Database is unavailable. Check MongoDB Atlas connectivity and MONGODB_URI.",
      );
    } finally {
      cache.promise = null;
    }
  });
  return cache.promise;
}
