import type { Inventory, Waste } from "../validators/schemas.js";
import { analytics, expiryStatus, quantities } from "./analytics.js";

// Send evidence rather than Mongoose documents, timestamps or repeated totals.
export function recommendationContext(
  menu: any,
  inventory: Inventory[],
  logs: Waste[],
  inputs: { expectedStudents?: number; additionalInstructions?: string },
  buffer: number,
  dataRange: { from: string; to: string },
) {
  const stats = analytics(logs, inventory);
  const group = (g: (typeof stats.byMeal)[number]) => ({
    name: g.name,
    recordCount: g.count,
    averageWasteKg: g.averageWaste,
    averageStudents: g.averageStudents,
    plateWasteKg: g.plate,
    surplusWasteKg: g.surplus,
    preparationWasteKg: g.preparation,
    consumedPerStudentKg: g.consumedPerStudent,
  });
  const record = (r: Waste | null) =>
    r
      ? {
          date: r.date,
          mealType: r.mealType,
          menuItems: r.menuItems,
          plateWasteKg: r.plateWasteKg,
          surplusWasteKg: r.surplusWasteKg,
          preparationWasteKg: r.preparationWasteKg,
        }
      : null;
  const context = {
    currentMenu:
      menu?.days?.map((d: any) => ({
        day: d.day,
        breakfast: d.breakfast,
        lunch: d.lunch,
        snacks: d.snacks,
        dinner: d.dinner,
      })) ?? null,
    inventory: inventory.map((i) => ({
      name: i.name,
      quantity: i.quantity,
      unit: i.unit,
      expiryDate: i.expiryDate || null,
      status: expiryStatus(i),
    })),
    statistics: {
      recordCount: stats.recordCount,
      averageStudents: stats.averageStudents,
      studentsServed: stats.students,
      foodPreparedKg: stats.prepared,
      cookedFoodConsumedKg: stats.consumed,
      totalWasteKg: stats.totalWaste,
      plateWasteKg: stats.plate,
      surplusWasteKg: stats.surplus,
      preparationWasteKg: stats.preparation,
      wastePercentage: stats.wastePercentage,
      wastePerStudentKg: stats.wastePerStudent,
      preparedPerStudentKg: stats.preparedPerStudent,
      consumedPerStudentKg: stats.consumedPerStudent,
      byMeal: stats.byMeal.map(group),
      combinations: stats.combinations.slice(0, 10).map(group),
      dailyTrends: stats.daily.map((d) => ({
        date: d.name,
        plate: d.plate,
        surplus: d.surplus,
        preparation: d.preparation,
      })),
      inventorySummary: stats.inventorySummary,
      highest: record(stats.highest),
      lowest: record(stats.lowest),
    },
    quantityHeuristic: quantities(logs, inputs.expectedStudents, buffer),
    ...inputs,
    dataRange,
  };
  // Sub-gram precision is not useful to the model and bloats token usage.
  return JSON.parse(
    JSON.stringify(context, (_key, value) =>
      typeof value === "number" ? Math.round(value * 1000) / 1000 : value,
    ),
  );
}
