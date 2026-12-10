import express, {
  type Request,
  type Response,
  type NextFunction,
} from "express";
import cors from "cors";
import rateLimit from "express-rate-limit";
import mongoose from "mongoose";
import { z, ZodError } from "zod";
import { env } from "./config/env.js";
import { connectDatabase } from "./config/database.js";
import {
  WeeklyMenu,
  WasteLog,
  InventoryItem,
  Recommendation,
} from "./models/index.js";
import {
  menuSchema,
  wasteSchema,
  inventorySchema,
  generateSchema,
  calendar,
  meals,
  type Waste,
  type Inventory,
} from "./validators/schemas.js";
import {
  analytics,
  today,
  shiftDate,
  quantities,
} from "./services/analytics.js";
import { recommendationContext } from "./services/recommendation-context.js";
import { generateAI, ServiceError } from "./services/ai.js";
export const app = express();
// Production is same-origin. An explicit extra origin is optional, never wildcard.
if (env.NODE_ENV !== "production" || env.FRONTEND_URL)
  app.use(cors({ origin: env.FRONTEND_URL || "http://localhost:5173" }));
if (process.env.VERCEL) app.set("trust proxy", 1);
app.use(express.json({ limit: "100kb" }));
const route =
  (fn: (req: Request, res: Response) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res)).catch(next);
  };
const ok = (res: Response, data: unknown, status = 200) =>
  res.status(status).json({ success: true, data });
// Unknown API paths still reach the JSON 404 even when the database is offline.
app.use((req, res, next) => {
  if (
    !/^\/api\/(health|menu|waste-logs|inventory|analytics|recommendations)(\/|$)/.test(
      req.path,
    )
  )
    return next();
  void connectDatabase()
    .then(() => next())
    .catch((error) => {
      if (req.path === "/api/health")
        return res.status(503).json({
          success: false,
          data: { database: "disconnected" },
          message: error.message,
        });
      next(error);
    });
});
app.get("/api/health", (_req, res) =>
  res.status(mongoose.connection.readyState === 1 ? 200 : 503).json({
    success: mongoose.connection.readyState === 1,
    data: {
      database:
        mongoose.connection.readyState === 1 ? "connected" : "disconnected",
    },
  }),
);
app.param("id", (req, _res, next, id) => {
  if (!mongoose.isValidObjectId(id))
    return next(new ServiceError(400, "Invalid record ID"));
  next();
});
app.get(
  "/api/menu",
  route(async (_req, res) => ok(res, await WeeklyMenu.findById("active"))),
);
app.put(
  "/api/menu",
  route(async (req, res) =>
    ok(
      res,
      await WeeklyMenu.findByIdAndUpdate("active", menuSchema.parse(req.body), {
        upsert: true,
        returnDocument: "after",
        runValidators: true,
      }),
    ),
  ),
);
const querySchema = z
  .object({
    from: calendar.optional(),
    to: calendar.optional(),
    mealType: z.enum(meals).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    order: z.enum(["asc", "desc"]).default("desc"),
  })
  .refine(
    (q) => !q.from || !q.to || q.from <= q.to,
    "Start date must precede end date",
  );
function dateFilter(from?: string, to?: string) {
  return from || to
    ? { date: { ...(from ? { $gte: from } : {}), ...(to ? { $lte: to } : {}) } }
    : {};
}
app.get(
  "/api/waste-logs",
  route(async (req, res) => {
    const q = querySchema.parse(req.query),
      filter = {
        ...dateFilter(q.from, q.to),
        ...(q.mealType ? { mealType: q.mealType } : {}),
      };
    const [items, total] = await Promise.all([
      WasteLog.find(filter)
        .sort({ date: q.order === "asc" ? 1 : -1, mealType: 1 })
        .skip((q.page - 1) * q.limit)
        .limit(q.limit),
      WasteLog.countDocuments(filter),
    ]);
    return ok(res, { items, total, page: q.page, limit: q.limit });
  }),
);
app.post(
  "/api/waste-logs",
  route(async (req, res) =>
    ok(res, await WasteLog.create(wasteSchema.parse(req.body)), 201),
  ),
);
app.get(
  "/api/inventory",
  route(async (req, res) => {
    const search = z
      .string()
      .max(100)
      .parse(req.query.search ?? "");
    const items = await InventoryItem.find().sort({ name: 1 });
    return ok(
      res,
      items.filter((i) => i.name?.toLowerCase().includes(search.toLowerCase())),
    );
  }),
);
app.post(
  "/api/inventory",
  route(async (req, res) => {
    const v = inventorySchema.parse(req.body);
    return ok(
      res,
      await InventoryItem.create({
        ...v,
        normalizedName: v.name.toLowerCase().replace(/\s+/g, " "),
      }),
      201,
    );
  }),
);
for (const [path, Model, schema] of [
  ["waste-logs", WasteLog, wasteSchema],
  ["inventory", InventoryItem, inventorySchema],
] as const) {
  const model = Model as any;
  app.get(
    `/api/${path}/:id`,
    route(async (req, res) => {
      const item = await model.findById(req.params.id);
      if (!item) throw new ServiceError(404, "Record not found");
      return ok(res, item);
    }),
  );
  app.patch(
    `/api/${path}/:id`,
    route(async (req, res) => {
      const item = await model.findById(req.params.id);
      if (!item) throw new ServiceError(404, "Record not found");
      const value = schema.parse({ ...item.toObject(), ...req.body });
      return ok(
        res,
        await model.findByIdAndUpdate(
          req.params.id,
          {
            ...value,
            ...("name" in value
              ? {
                  normalizedName: value.name.toLowerCase().replace(/\s+/g, " "),
                }
              : {}),
          },
          { returnDocument: "after", runValidators: true },
        ),
      );
    }),
  );
  app.delete(
    `/api/${path}/:id`,
    route(async (req, res) => {
      const item = await model.findByIdAndDelete(req.params.id);
      if (!item) throw new ServiceError(404, "Record not found");
      return ok(res, { deleted: true });
    }),
  );
}
app.get(
  "/api/analytics/dashboard",
  route(async (req, res) => {
    const q = querySchema.parse(req.query);
    const [logs, stock, latest] = await Promise.all([
      WasteLog.find(dateFilter(q.from, q.to)).lean(),
      InventoryItem.find().lean(),
      Recommendation.findOne().sort({ createdAt: -1 }).lean(),
    ]);
    return ok(res, {
      ...analytics(logs as Waste[], stock as Inventory[]),
      latestRecommendation: latest,
    });
  }),
);
app.get(
  "/api/recommendations/latest",
  route(async (_req, res) =>
    ok(res, await Recommendation.findOne().sort({ createdAt: -1 })),
  ),
);
// Best-effort guards only: each serverless instance has independent memory.
let generating = false;
app.post(
  "/api/recommendations/generate",
  rateLimit({
    windowMs: 60000,
    limit: 3,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) =>
      res.status(429).json({
        success: false,
        message: "Please wait before generating more recommendations.",
      }),
  }),
  route(async (req, res) => {
    const inputs = generateSchema.parse(req.body);
    if (generating)
      throw new ServiceError(
        409,
        "A recommendation is already being generated.",
      );
    generating = true;
    try {
      const to = today(),
        from = shiftDate(to, -29);
      const [logs, stock, menu] = await Promise.all([
        WasteLog.find(dateFilter(from, to)).lean(),
        InventoryItem.find().lean(),
        WeeklyMenu.findById("active").lean(),
      ]);
      const output = await generateAI(
        recommendationContext(
          menu,
          stock as Inventory[],
          logs as Waste[],
          inputs,
          env.FOOD_QUANTITY_BUFFER_PERCENT,
          { from, to },
        ),
      );
      output.quantitySuggestions = quantities(
        logs as Waste[],
        inputs.expectedStudents,
        env.FOOD_QUANTITY_BUFFER_PERCENT,
      );
      return ok(
        res,
        await Recommendation.create({
          ...output,
          ...inputs,
          model: env.GROQ_MODEL,
          dataRange: { from, to, recordCount: logs.length },
        }),
        201,
      );
    } finally {
      generating = false;
    }
  }),
);
app.post(
  "/api/recommendations/:id/apply",
  route(async (req, res) => {
    z.object({ confirmed: z.literal(true) }).parse(req.body);
    const r = await Recommendation.findById(req.params.id);
    if (!r) throw new ServiceError(404, "Recommendation not found");
    return ok(
      res,
      await WeeklyMenu.findByIdAndUpdate(
        "active",
        menuSchema.parse({ days: r.weeklyMenu.map((d) => d.toObject()) }),
        { returnDocument: "after", upsert: true },
      ),
    );
  }),
);
app.use((_req, _res, next) =>
  next(new ServiceError(404, "Endpoint not found")),
);
app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  void _next;
  const duplicate = err.code === 11000;
  const status = duplicate
    ? 409
    : err instanceof ZodError
      ? 400
      : err instanceof ServiceError
        ? err.status
        : err.type === "entity.too.large"
          ? 413
          : err instanceof SyntaxError
            ? 400
            : 500;
  res.status(status).json({
    success: false,
    message: duplicate
      ? "A record with this date and meal, or ingredient name, already exists."
      : err instanceof ZodError
        ? err.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")
        : err instanceof ServiceError
          ? err.message
          : status === 400
            ? "Invalid JSON request."
            : status === 413
              ? "Request too large."
              : "Unable to complete request. Please try again.",
  });
});

export default app;
