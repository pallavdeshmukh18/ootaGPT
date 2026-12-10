import { meals, type Waste, type Inventory } from "../validators/schemas.js";
export const today = () =>
  new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
export const shiftDate = (date: string, n: number) =>
  new Date(Date.parse(date + "T12:00:00Z") + n * 86400000)
    .toISOString()
    .slice(0, 10);
export const normalizeMenu = (items: string[]) =>
  items
    .map((s) => s.trim().toLowerCase().replace(/\s+/g, " "))
    .sort()
    .join(" · ");
export function expiryStatus(
  item: Pick<Inventory, "quantity" | "expiryDate">,
  date = today(),
) {
  return item.expiryDate && item.expiryDate < date
    ? "expired"
    : item.quantity === 0
      ? "out of stock"
      : item.expiryDate && item.expiryDate <= shiftDate(date, 3)
        ? "expiring soon"
        : "available";
}
const ratio = (a: number, b: number) => (b ? a / b : 0);
export function analytics(logs: Waste[], inventory: Inventory[] = []) {
  const totals = logs.reduce(
    (a, l) => ({
      plate: a.plate + l.plateWasteKg,
      surplus: a.surplus + l.surplusWasteKg,
      preparation: a.preparation + l.preparationWasteKg,
      prepared: a.prepared + l.foodPreparedKg,
      students: a.students + l.studentCount,
    }),
    { plate: 0, surplus: 0, preparation: 0, prepared: 0, students: 0 },
  );
  const cooked = totals.plate + totals.surplus,
    consumed = totals.prepared - cooked;
  const groups = (key: (l: Waste) => string) => {
    const map = new Map<string, Waste[]>();
    logs.forEach((l) => {
      const k = key(l);
      map.set(k, [...(map.get(k) || []), l]);
    });
    return [...map].map(([name, ls]) => {
      const t = ls.reduce(
        (a, l) => ({
          waste:
            a.waste + l.plateWasteKg + l.surplusWasteKg + l.preparationWasteKg,
          plate: a.plate + l.plateWasteKg,
          surplus: a.surplus + l.surplusWasteKg,
          preparation: a.preparation + l.preparationWasteKg,
          students: a.students + l.studentCount,
          prepared: a.prepared + l.foodPreparedKg,
        }),
        {
          waste: 0,
          plate: 0,
          surplus: 0,
          preparation: 0,
          students: 0,
          prepared: 0,
        },
      );
      return {
        name,
        ...t,
        count: ls.length,
        averageWaste: t.waste / ls.length,
        averageStudents: t.students / ls.length,
        consumedPerStudent: ratio(t.prepared - t.plate - t.surplus, t.students),
      };
    });
  };
  const sorted = [...logs].sort(
    (a, b) =>
      a.plateWasteKg +
      a.surplusWasteKg +
      a.preparationWasteKg -
      (b.plateWasteKg + b.surplusWasteKg + b.preparationWasteKg),
  );
  return {
    ...totals,
    totalWaste: cooked + totals.preparation,
    cookedFoodWaste: cooked,
    consumed,
    wastePercentage: ratio(cooked, totals.prepared) * 100,
    wastePerStudent: ratio(cooked, totals.students),
    preparedPerStudent: ratio(totals.prepared, totals.students),
    consumedPerStudent: ratio(consumed, totals.students),
    averageStudents: ratio(totals.students, logs.length),
    recordCount: logs.length,
    daily: groups((l) => l.date).sort((a, b) => a.name.localeCompare(b.name)),
    byMeal: groups((l) => l.mealType),
    combinations: groups((l) => normalizeMenu(l.menuItems)).sort(
      (a, b) => b.averageWaste - a.averageWaste,
    ),
    lowest: sorted[0] || null,
    highest: sorted.at(-1) || null,
    recent: [...logs].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5),
    inventorySummary: {
      total: inventory.length,
      expired: inventory.filter((i) => expiryStatus(i) === "expired").length,
      expiring: inventory.filter((i) => expiryStatus(i) === "expiring soon")
        .length,
      outOfStock: inventory.filter((i) => i.quantity === 0).length,
    },
  };
}
export function quantities(logs: Waste[], expected?: number, buffer = 5) {
  const a = analytics(logs);
  return meals.flatMap((meal) => {
    const m = a.byMeal.find((m) => m.name === meal);
    if (!m || m.count < 3) return [];
    const students = expected ?? Math.round(m.averageStudents);
    const kg = m.consumedPerStudent * students * (1 + buffer / 100);
    return kg > 0
      ? [
          {
            mealType: meal,
            expectedStudents: students,
            recommendedCookedFoodKg: Math.round(kg * 100) / 100,
            reason: `Historical consumption per student with a ${buffer}% buffer; a heuristic, not a trained prediction.`,
          },
        ]
      : [];
  });
}
