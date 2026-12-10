import mongoose from "mongoose";
import { env } from "../src/config/env.js";
import { WeeklyMenu, WasteLog, InventoryItem } from "../src/models/index.js";
import { days, meals, wasteSchema } from "../src/validators/schemas.js";
import { today, shiftDate } from "../src/services/analytics.js";
const breakfasts = [
  ["Poha", "Tea"],
  ["Idli", "Sambar"],
  ["Upma", "Tea"],
  ["Dosa", "Chutney"],
  ["Poha", "Banana"],
  ["Paratha", "Curd"],
  ["Idli", "Tea"],
];
const lunches = [
  ["Dal", "Rice", "Chapati", "Aloo Sabzi"],
  ["Rajma", "Rice"],
  ["Chole", "Chapati"],
  ["Dal", "Rice", "Cabbage Sabzi"],
  ["Pulao", "Raita"],
  ["Paneer", "Chapati", "Rice"],
  ["Khichdi", "Curd"],
];
const menu = days.map((day, i) => ({
  day,
  breakfast: breakfasts[i],
  lunch: lunches[i],
  snacks: i % 2 ? ["Samosa", "Tea"] : ["Banana", "Tea"],
  dinner: lunches[(i + 3) % 7],
}));
try {
  await mongoose.connect(env.MONGODB_URI);
  await Promise.all([WasteLog.init(), InventoryItem.init()]);
  const dbName = mongoose.connection.name;
  if (
    !/(demo|test)$/i.test(dbName) &&
    process.env.SEED_ALLOW_NON_DEMO !== "true"
  )
    throw new Error(
      "Seed requires a database ending in demo/test or SEED_ALLOW_NON_DEMO=true. Existing records are never deleted.",
    );
  await WeeklyMenu.updateOne(
    { _id: "active" },
    { $setOnInsert: { days: menu } },
    { upsert: true },
  );
  const stock = [
    "Rice",
    "Wheat flour",
    "Potatoes",
    "Onions",
    "Tomatoes",
    "Toor dal",
    "Cooking oil",
    "Chickpeas",
    "Rajma",
    "Paneer",
    "Curd",
    "Milk",
    "Tea",
    "Sugar",
    "Semolina",
    "Poha",
    "Bananas",
    "Cabbage",
  ];
  for (const [i, name] of stock.entries())
    await InventoryItem.updateOne(
      { normalizedName: name.toLowerCase() },
      {
        $setOnInsert: {
          name,
          normalizedName: name.toLowerCase(),
          quantity: i === 8 ? 0 : Math.max(2, 50 - i * 2),
          unit: i === 6 || i === 11 ? "litres" : "kg",
          expiryDate: shiftDate(
            today(),
            i === 4 ? -1 : i % 4 === 0 ? 2 : 20 + i,
          ),
          notes: "Synthetic demonstration inventory",
        },
      },
      { upsert: true },
    );
  let inserted = 0;
  for (let offset = 29; offset >= 0; offset--) {
    const date = shiftDate(today(), -offset),
      dayIndex = (new Date(date + "T12:00:00Z").getUTCDay() + 6) % 7;
    for (const [j, mealType] of meals.entries()) {
      const studentCount =
        (dayIndex > 4 ? 120 : 180) + ((offset * 7 + j * 11) % 31) - 15;
      const foodPreparedKg =
        Math.round(studentCount * [0.22, 0.5, 0.12, 0.46][j] * 100) / 100;
      const high = dayIndex === 2 && j === 3;
      const plateWasteKg = +(
          foodPreparedKg * (high ? 0.14 : 0.04 + (offset % 4) * 0.01)
        ).toFixed(2),
        surplusWasteKg = +(
          foodPreparedKg * (high ? 0.18 : 0.03 + (offset % 3) * 0.02)
        ).toFixed(2);
      const v = wasteSchema.parse({
        date,
        mealType,
        menuItems: menu[dayIndex][mealType.toLowerCase() as "breakfast"],
        studentCount,
        foodPreparedKg,
        plateWasteKg,
        surplusWasteKg,
        preparationWasteKg: +(foodPreparedKg * 0.025).toFixed(2),
        notes: "Synthetic demonstration record",
      });
      const r = await WasteLog.updateOne(
        { date, mealType },
        { $setOnInsert: v },
        { upsert: true },
      );
      inserted += r.upsertedCount;
    }
  }
  console.log(
    `Seed complete: ${inserted} synthetic meal logs inserted. Existing records preserved.`,
  );
} catch (e) {
  console.error(e instanceof Error ? e.message : "Seed failed");
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
