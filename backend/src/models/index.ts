import mongoose, { Schema, type Model, type InferSchemaType } from "mongoose";
import { days, meals } from "../validators/schemas.js";
mongoose.set("maxTimeMS", 5000);
function cachedModel<S extends Schema>(
  name: string,
  schema: S,
): Model<InferSchemaType<S>> {
  return (mongoose.models[name] ?? mongoose.model(name, schema)) as Model<
    InferSchemaType<S>
  >;
}
const day = {
  day: { type: String, enum: days, required: true },
  breakfast: [String],
  lunch: [String],
  snacks: [String],
  dinner: [String],
};
export const WeeklyMenu = cachedModel(
  "WeeklyMenu",
  new Schema(
    { _id: { type: String, default: "active" }, days: [day] },
    { timestamps: true },
  ),
);
const waste = new Schema(
  {
    date: { type: String, required: true },
    mealType: { type: String, enum: meals, required: true },
    menuItems: [String],
    studentCount: { type: Number, required: true },
    foodPreparedKg: Number,
    plateWasteKg: Number,
    surplusWasteKg: Number,
    preparationWasteKg: Number,
    notes: String,
  },
  { timestamps: true },
);
waste.index({ date: 1, mealType: 1 }, { unique: true });
export const WasteLog = cachedModel("WasteLog", waste);
const inventory = new Schema(
  {
    name: String,
    normalizedName: { type: String, unique: true },
    quantity: Number,
    unit: {
      type: String,
      enum: ["kg", "g", "litres", "ml", "pieces", "packets"],
    },
    expiryDate: String,
    notes: String,
  },
  { timestamps: true },
);
export const InventoryItem = cachedModel("InventoryItem", inventory);
export const Recommendation = cachedModel(
  "Recommendation",
  new Schema(
    {
      generationType: {
        type: String,
        enum: ["insights", "schedule"],
        default: "insights",
      },
      analysisOverview: Schema.Types.Mixed,
      keyFindings: [Schema.Types.Mixed],
      quantityComparisons: [Schema.Types.Mixed],
      inventoryOverview: Schema.Types.Mixed,
      activeMenuSnapshot: [day],
      changes: [Schema.Types.Mixed],
      modifiedMeals: Number,
      unchangedMeals: Number,
      unmetConstraints: [String],
      previousScheduleId: {
        type: Schema.Types.ObjectId,
        ref: "Recommendation",
      },
      summary: String,
      insights: [Schema.Types.Mixed],
      recommendations: [Schema.Types.Mixed],
      weeklyMenu: [{ ...day, reason: String }],
      quantitySuggestions: [Schema.Types.Mixed],
      suggestedPurchases: [Schema.Types.Mixed],
      additionalInstructions: String,
      expectedStudents: Number,
      provider: { type: String, enum: ["groq", "gemini"] },
      model: String,
      dataRange: Schema.Types.Mixed,
    },
    { timestamps: true },
  ),
);
