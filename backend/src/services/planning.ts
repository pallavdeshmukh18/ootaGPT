import { InventoryItem, WeeklyMenu, WasteLog } from "../models/index.js";
import type { Waste, Inventory } from "../validators/schemas.js";
import {
  analytics,
  expiryStatus,
  quantities,
  today,
  shiftDate,
} from "./analytics.js";
import { recommendationContext } from "./recommendation-context.js";
import { env } from "../config/env.js";
export type PlanningInputs = {
  expectedStudents?: number;
  additionalInstructions?: string;
};
export function analysisSnapshot(
  logs: Waste[],
  stock: Inventory[],
  inputs: PlanningInputs,
  range: { from: string; to: string },
) {
  const a = analytics(logs, stock),
    round = (n: number) => Math.round(n * 100) / 100;
  const quantityComparisons = quantities(
    logs,
    inputs.expectedStudents,
    env.FOOD_QUANTITY_BUFFER_PERCENT,
  ).map((q) => {
    const m = a.byMeal.find((m) => m.name === q.mealType)!;
    const comparablePreparedKg = round(
      (m.prepared / m.students) * q.expectedStudents,
    );
    return {
      ...q,
      historicalAveragePreparedKg: round(m.prepared / m.count),
      historicalAverageStudents: round(m.averageStudents),
      comparablePreparedKg,
      adjustmentKg: round(q.recommendedCookedFoodKg - comparablePreparedKg),
      records: m.count,
    };
  });
  const item = (s: Inventory) => ({
    name: s.name,
    quantity: s.quantity,
    unit: s.unit,
    expiryDate: s.expiryDate || null,
  });
  const keyFindings: {
    title: string;
    description: string;
    category: string;
  }[] = [];
  const surplus = [...a.byMeal]
    .filter((m) => m.count >= 3)
    .sort((a, b) => b.surplus / b.count - a.surplus / a.count)[0];
  if (surplus && surplus.surplus > 0)
    keyFindings.push({
      title: `Review ${surplus.name.toLowerCase()} surplus`,
      description: `${round(surplus.surplus / surplus.count)} kg average unserved surplus across ${surplus.count} recorded ${surplus.name.toLowerCase()} meals.`,
      category: "surplus_waste",
    });
  for (const m of a.byMeal) {
    const records = logs.filter((l) => l.mealType === m.name),
      weekend = records.filter((l) =>
        [0, 6].includes(new Date(l.date + "T12:00:00Z").getUTCDay()),
      ),
      weekday = records.filter(
        (l) => ![0, 6].includes(new Date(l.date + "T12:00:00Z").getUTCDay()),
      );
    if (weekend.length >= 3 && weekday.length >= 3) {
      const w =
          weekend.reduce((s, l) => s + l.studentCount, 0) / weekend.length,
        d = weekday.reduce((s, l) => s + l.studentCount, 0) / weekday.length;
      if (w < d) {
        keyFindings.push({
          title: `Lower weekend ${m.name.toLowerCase()} attendance`,
          description: `${round(w)} students per weekend meal (${weekend.length} records), versus ${round(d)} on weekdays (${weekday.length} records).`,
          category: "menu",
        });
        break;
      }
    }
  }
  const expiring = stock.filter((s) => expiryStatus(s) === "expiring soon");
  if (expiring.length)
    keyFindings.push({
      title: `${expiring.length} ingredients approaching expiry`,
      description: expiring
        .slice(0, 3)
        .map(
          (s) => `${s.name}: ${s.quantity} ${s.unit}, expires ${s.expiryDate}`,
        )
        .join("; "),
      category: "inventory",
    });
  if (keyFindings.length < 3 && a.recordCount >= 3 && a.plate > 0)
    keyFindings.push({
      title: "Food left on plates",
      description: `${round(a.plate)} kg plate waste across ${a.recordCount} recorded meals; preparation waste is measured separately.`,
      category: "plate_waste",
    });
  return {
    keyFindings: keyFindings.slice(0, 3),
    analysisOverview: {
      ...range,
      recordCount: logs.length,
      averageStudents: round(a.averageStudents),
      wastePercentage: round(a.wastePercentage),
      totalWasteKg: round(a.totalWaste),
    },
    quantityComparisons,
    inventoryOverview: {
      expiring: stock
        .filter((s) => expiryStatus(s) === "expiring soon")
        .map(item),
      available: stock
        .filter((s) => expiryStatus(s) === "available" && s.quantity > 0)
        .sort((a, b) => a.name.localeCompare(b.name))
        .slice(0, 12)
        .map(item),
      outOfStock: stock
        .filter((s) => s.quantity === 0 && expiryStatus(s) !== "expired")
        .map(item),
      expiredCount: stock.filter((s) => expiryStatus(s) === "expired").length,
    },
  };
}
export async function loadPlanningData(inputs: PlanningInputs) {
  const to = today(),
    from = shiftDate(to, -29);
  const [rawLogs, rawStock, menu] = await Promise.all([
    WasteLog.find({ date: { $gte: from, $lte: to } }).lean(),
    InventoryItem.find().lean(),
    WeeklyMenu.findById("active").lean(),
  ]);
  const logs = rawLogs as Waste[],
    stock = rawStock as Inventory[];
  return {
    menu,
    logs,
    stock,
    from,
    to,
    context: recommendationContext(
      menu,
      stock,
      logs,
      {
        expectedStudents: inputs.expectedStudents,
        additionalInstructions: inputs.additionalInstructions,
      },
      env.FOOD_QUANTITY_BUFFER_PERCENT,
      { from, to },
    ),
    snapshot: analysisSnapshot(logs, stock, inputs, { from, to }),
  };
}
