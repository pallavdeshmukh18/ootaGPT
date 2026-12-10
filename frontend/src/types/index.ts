export const days = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];
export const meals = ["Breakfast", "Lunch", "Snacks", "Dinner"];
export const productName = "OotaGPT";
export type Day = {
  day: string;
  breakfast: string[];
  lunch: string[];
  snacks: string[];
  dinner: string[];
  reason?: string;
};
export type Waste = {
  _id: string;
  date: string;
  mealType: string;
  menuItems: string[];
  studentCount: number;
  foodPreparedKg: number;
  plateWasteKg: number;
  surplusWasteKg: number;
  preparationWasteKg: number;
  notes?: string;
};
export type Stock = {
  _id: string;
  name: string;
  quantity: number;
  unit: string;
  expiryDate?: string;
  notes?: string;
};
export type Advice = {
  _id: string;
  createdAt: string;
  summary: string;
  insights: { title: string; description: string; category: string }[];
  recommendations: {
    title: string;
    description: string;
    reason: string;
    priority: string;
    category: string;
  }[];
  weeklyMenu: Day[];
  quantitySuggestions: {
    mealType: string;
    expectedStudents: number;
    recommendedCookedFoodKg: number;
    reason: string;
  }[];
  suggestedPurchases: { ingredient: string; reason: string }[];
  dataRange: { from: string; to: string; recordCount: number };
};
