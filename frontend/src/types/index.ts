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
  provider?: "groq" | "gemini";
  model?: string;
  analysisOverview?: AnalysisOverview;
  keyFindings?: { title: string; description: string; category: string }[];
  quantityComparisons?: QuantityComparison[];
  inventoryOverview?: InventoryEvidence;
  additionalInstructions?: string;
  expectedStudents?: number;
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
export type AnalysisOverview = {
  from: string;
  to: string;
  recordCount: number;
  averageStudents: number;
  wastePercentage: number;
  totalWasteKg: number;
};
export type QuantityComparison = {
  mealType: string;
  expectedStudents: number;
  historicalAveragePreparedKg: number;
  historicalAverageStudents: number;
  comparablePreparedKg: number;
  recommendedCookedFoodKg: number;
  adjustmentKg: number;
  reason: string;
  records: number;
};
export type InventoryEvidenceItem = {
  name: string;
  quantity: number;
  unit: string;
  expiryDate: string | null;
};
export type InventoryEvidence = {
  expiring: InventoryEvidenceItem[];
  available: InventoryEvidenceItem[];
  outOfStock: InventoryEvidenceItem[];
  expiredCount: number;
};
export type ScheduleChange = {
  day: string;
  mealType: string;
  previousMenu: string[];
  suggestedMenu: string[];
  reason: string;
};
export type GeneratedSchedule = {
  provider?: "groq" | "gemini";
  _id: string;
  generationType: "schedule";
  weeklyMenu: Day[];
  activeMenuSnapshot: Day[];
  summary: string;
  changes: ScheduleChange[];
  modifiedMeals: number;
  unchangedMeals: number;
  suggestedPurchases: { ingredient: string; reason: string }[];
  unmetConstraints: string[];
  previousScheduleId?: string;
  additionalInstructions?: string;
  expectedStudents?: number;
  createdAt: string;
  model: string;
  dataRange: { from: string; to: string; recordCount: number };
};
