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
    averagePreparedKg: g.prepared / g.count,
    preparedPerStudentKg: g.students ? g.prepared / g.students : 0,
    plateWastePercentage: g.prepared ? (g.plate / g.prepared) * 100 : 0,
    surplusWastePercentage: g.prepared ? (g.surplus / g.prepared) * 100 : 0,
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
  const weekend = (l: Waste) =>
    [0, 6].includes(new Date(l.date + "T12:00:00Z").getUTCDay());
  const attendance = stats.byMeal.map((m) => {
    const recorded = logs.filter((l) => l.mealType === m.name);
    const weekday = recorded.filter((l) => !weekend(l)),
      weekends = recorded.filter(weekend);
    return {
      mealType: m.name,
      weekdayRecords: weekday.length,
      weekendRecords: weekends.length,
      weekdayAverageStudents: weekday.length
        ? weekday.reduce((s, l) => s + l.studentCount, 0) / weekday.length
        : null,
      weekendAverageStudents: weekends.length
        ? weekends.reduce((s, l) => s + l.studentCount, 0) / weekends.length
        : null,
    };
  });
  const dayGroups = new Map<string, Waste[]>();
  for (const l of logs) {
    const name =
      new Date(l.date + "T12:00:00Z").toLocaleDateString("en-US", {
        weekday: "long",
        timeZone: "UTC",
      }) +
      " " +
      l.mealType;
    dayGroups.set(name, [...(dayGroups.get(name) || []), l]);
  }
  const mealDayPatterns = [...dayGroups]
    .filter(([, records]) => records.length >= 3)
    .map(([name, records]) => {
      const a = analytics(records);
      return {
        name,
        records: records.length,
        plateWastePercentage: a.wastePercentage
          ? (a.plate / a.prepared) * 100
          : 0,
        averagePlateWasteKg: a.plate / records.length,
        averageStudents: a.averageStudents,
      };
    })
    .sort((a, b) => b.plateWastePercentage - a.plateWastePercentage)
    .slice(0, 4);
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
      attendance,
      mealDayPatterns,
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
