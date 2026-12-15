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
  scheduleRequestSchema,
  scheduleSchema,
  weekSchema,
  type MenuDay,
  calendar,
  meals,
  type Waste,
  type Inventory,
} from "./validators/schemas.js";
import { analytics, quantities } from "./services/analytics.js";
import { loadPlanningData } from "./services/planning.js";
import { generateSchedule, compareMenus } from "./services/schedule.js";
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
      Recommendation.findOne({ generationType: { $ne: "schedule" } })
        .sort({ createdAt: -1 })
        .lean(),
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
    ok(
      res,
      await Recommendation.findOne({
        generationType: { $ne: "schedule" },
      }).sort({ createdAt: -1 }),
    ),
  ),
);
const generationLimit = () =>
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
  });
// Best-effort guards only: each serverless instance has independent memory.
let generating = false;
app.post(
  "/api/recommendations/generate",
  generationLimit(),
  route(async (req, res) => {
    const inputs = generateSchema.parse(req.body);
    if (generating)
      throw new ServiceError(
        409,
        "A recommendation is already being generated.",
      );
    generating = true;
    try {
      const plan = await loadPlanningData(inputs);
      const output = await generateAI({
        ...plan.context,
        quantityComparisons: plan.snapshot.quantityComparisons,
      });
      output.quantitySuggestions = quantities(
        plan.logs,
        inputs.expectedStudents,
        env.FOOD_QUANTITY_BUFFER_PERCENT,
      );
      return ok(
        res,
        await Recommendation.create({
          ...output,
          ...inputs,
          generationType: "insights",
          ...plan.snapshot,
          model: output.model,
          provider: output.provider,
          dataRange: {
            from: plan.from,
            to: plan.to,
            recordCount: plan.logs.length,
          },
        }),
        201,
      );
    } finally {
      generating = false;
    }
  }),
);
let generatingSchedule = false;
app.get(
  "/api/recommendations/schedule/latest",
  route(async (_req, res) =>
    ok(
      res,
      await Recommendation.findOne({ generationType: "schedule" }).sort({
        createdAt: -1,
      }),
    ),
  ),
);
app.post(
  "/api/recommendations/schedule/generate",
  generationLimit(),
  route(async (req, res) => {
    const inputs = scheduleRequestSchema.parse(req.body);
    if (generatingSchedule)
      throw new ServiceError(409, "A schedule is already being generated.");
    generatingSchedule = true;
    try {
      const previous = inputs.previousScheduleId
        ? await Recommendation.findOne({
            _id: inputs.previousScheduleId,
            generationType: "schedule",
          }).lean()
        : null;
      if (inputs.previousScheduleId && !previous)
        throw new ServiceError(404, "Previous schedule not found.");
      const previousMenu = previous ? scheduleSchema.safeParse(previous) : null;
      if (previousMenu && !previousMenu.success)
        throw new ServiceError(
          409,
          "The previous schedule is invalid. Generate a fresh schedule instead.",
        );
      const plan = await loadPlanningData(inputs);
      const latest = await Recommendation.findOne({
        generationType: { $ne: "schedule" },
      })
        .sort({ createdAt: -1 })
        .lean();
      const output = await generateSchedule({
        ...plan.context,
        statistics: {
          ...plan.context.statistics,
          dailyTrends: undefined,
          highest: undefined,
          lowest: undefined,
          combinations: plan.context.statistics.combinations.slice(0, 6),
        },
        inventory: plan.context.inventory.filter(
          (i: { status: string; quantity: number }) =>
            i.status !== "expired" && i.quantity > 0,
        ),
        excludedExpiredItems: plan.snapshot.inventoryOverview.expiredCount,
        relevantRecommendations: latest
          ? {
              generatedAt: latest.createdAt,
              dataRange: latest.dataRange,
              items: latest.recommendations?.slice(0, 6).map((r) => ({
                title: String(r.title).slice(0, 80),
                action: String(r.description).slice(0, 180),
                evidence: String(r.reason).slice(0, 180),
                category: r.category,
              })),
            }
          : null,
        previousSchedule: previousMenu?.success
          ? previousMenu.data.weeklyMenu
          : null,
      });
      const active = plan.menu?.days.map((d) => ({
        day: d.day,
        breakfast: [...d.breakfast],
        lunch: [...d.lunch],
        snacks: [...d.snacks],
        dinner: [...d.dinner],
      })) as MenuDay[] | undefined;
      const comparison = compareMenus(
        active ?? [],
        output.weeklyMenu,
        output.changes,
        previousMenu?.success ? previousMenu.data.weeklyMenu : [],
        (previous?.changes ?? []) as any,
      );
      return ok(
        res,
        await Recommendation.create({
          ...output,
          ...comparison,
          ...inputs,
          generationType: "schedule",
          activeMenuSnapshot: active ?? [],
          model: output.model,
          provider: output.provider,
          dataRange: {
            from: plan.from,
            to: plan.to,
            recordCount: plan.logs.length,
          },
        }),
        201,
      );
    } finally {
      generatingSchedule = false;
    }
  }),
);
app.post(
  "/api/recommendations/schedule/:id/apply",
  route(async (req, res) => {
    z.object({ confirmed: z.literal(true) }).parse(req.body);
    const result = await Recommendation.findOne({
      _id: req.params.id,
      generationType: "schedule",
    });
    if (!result) throw new ServiceError(404, "Schedule not found.");
    const parsed = weekSchema.safeParse(
      result.weeklyMenu.map((d) => d.toObject()),
    );
    if (!parsed.success)
      throw new ServiceError(
        409,
        "The saved schedule is invalid and cannot be applied.",
      );
    return ok(
      res,
      await WeeklyMenu.findByIdAndUpdate(
        "active",
        { days: parsed.data },
        { returnDocument: "after", upsert: true, runValidators: true },
      ),
    );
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
