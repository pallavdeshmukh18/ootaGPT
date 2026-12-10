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
