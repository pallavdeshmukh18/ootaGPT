import { z } from "zod";
export const days = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;
export const meals = ["Breakfast", "Lunch", "Snacks", "Dinner"] as const;
export const calendar = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(
    (v) =>
      !Number.isNaN(Date.parse(v)) &&
      new Date(v).toISOString().slice(0, 10) === v,
    "Invalid calendar date",
  );
const dishes = z.array(z.string().trim().min(1).max(100)).min(1).max(20);
export const daySchema = z.object({
  day: z.enum(days),
  breakfast: dishes,
  lunch: dishes,
  snacks: dishes,
  dinner: dishes,
});
export const weekSchema = z
  .array(daySchema)
  .length(7)
  .refine(
    (v) => new Set(v.map((d) => d.day)).size === 7,
    "Require seven unique days",
  );
export const menuSchema = z.object({ days: weekSchema });
export const wasteSchema = z
  .object({
    date: calendar,
    mealType: z.enum(meals),
    menuItems: dishes,
    studentCount: z.number().int().positive().max(100000),
    foodPreparedKg: z.number().positive().max(100000),
    plateWasteKg: z.number().nonnegative(),
    surplusWasteKg: z.number().nonnegative(),
    preparationWasteKg: z.number().nonnegative(),
    notes: z.string().max(2000).optional(),
  })
  .refine((v) => v.plateWasteKg + v.surplusWasteKg <= v.foodPreparedKg, {
    message: "Plate and surplus waste cannot exceed prepared food",
    path: ["plateWasteKg"],
  });
export const inventorySchema = z.object({
  name: z.string().trim().min(1).max(100),
  quantity: z.number().nonnegative().max(1000000),
  unit: z.enum(["kg", "g", "litres", "ml", "pieces", "packets"]),
  expiryDate: calendar.or(z.literal("")).optional(),
  notes: z.string().max(2000).optional(),
});
const category = z.enum([
  "plate_waste",
  "surplus_waste",
  "preparation_waste",
  "inventory",
  "menu",
  "general",
]);
export const recommendationSchema = z.object({
  summary: z.string().min(1).max(6000),
  insights: z
    .array(z.object({ title: z.string(), description: z.string(), category }))
    .max(30),
  recommendations: z
    .array(
      z.object({
        title: z.string(),
        description: z.string(),
        reason: z.string(),
        priority: z.enum(["high", "medium", "low"]),
        category,
      }),
    )
    .max(40),
  weeklyMenu: z
    .array(daySchema.extend({ reason: z.string() }))
    .length(7)
    .refine((v) => new Set(v.map((d) => d.day)).size === 7),
  quantitySuggestions: z
    .array(
      z.object({
        mealType: z.enum(meals),
        expectedStudents: z.number().positive().int(),
        recommendedCookedFoodKg: z.number().positive(),
        reason: z.string(),
      }),
    )
    .max(4),
  suggestedPurchases: z
    .array(z.object({ ingredient: z.string(), reason: z.string() }))
    .max(40),
});
export const generateSchema = z.object({
  expectedStudents: z.number().int().positive().max(100000).optional(),
  additionalInstructions: z.string().max(2000).optional(),
});
export type Waste = z.infer<typeof wasteSchema>;
export type Inventory = z.infer<typeof inventorySchema>;

// Keep the original schema readable for saved records and API compatibility.
export const insightGenerationSchema = recommendationSchema.extend({
  summary: z.string().trim().min(1).max(450),
  insights: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(80),
        description: z.string().trim().min(1).max(280),
        category,
      }),
    )
    .max(3),
  recommendations: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(80),
        description: z.string().trim().min(1).max(320),
        reason: z.string().trim().min(1).max(280),
        priority: z.enum(["high", "medium", "low"]),
        category,
      }),
    )
    .max(6),
  suggestedPurchases: z
    .array(
      z.object({
        ingredient: z.string().trim().min(1).max(100),
        reason: z.string().trim().min(1).max(180),
      }),
    )
    .max(12),
});
export const scheduleRequestSchema = generateSchema
  .extend({
    previousScheduleId: z
      .string()
      .regex(/^[a-f\d]{24}$/i, "Invalid previous schedule ID")
      .optional(),
  })
  .strict();
export const scheduleChangeSchema = z.object({
  day: z.enum(days),
  mealType: z.enum(meals),
  previousMenu: z.array(z.string().trim().min(1).max(100)).max(20),
  suggestedMenu: dishes,
  reason: z.string().trim().min(1).max(180),
});
export const scheduleSchema = z.object({
  summary: z.string().trim().min(1).max(450),
  weeklyMenu: weekSchema,
  changes: z.array(scheduleChangeSchema).max(28),
  suggestedPurchases: z
    .array(
      z.object({
        ingredient: z.string().trim().min(1).max(100),
        reason: z.string().trim().min(1).max(180),
      }),
    )
    .max(12),
  unmetConstraints: z.array(z.string().trim().min(1).max(240)).max(8),
});
export type MenuDay = z.infer<typeof daySchema>;
export type ScheduleChange = z.infer<typeof scheduleChangeSchema>;
// Generation explains only the important changes; persistence can hold all 28
// deterministic differences, including retained reasons from earlier revisions.
export const scheduleGenerationSchema = scheduleSchema.extend({
  changes: z.array(scheduleChangeSchema).max(6),
});
