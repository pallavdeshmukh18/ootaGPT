import {
  days,
  meals,
  scheduleGenerationSchema,
  type MenuDay,
  type ScheduleChange,
} from "../validators/schemas.js";
import { normalizeMenu, UNEXPLAINED_CHANGE_REASON } from "../utils/menu.js";
import { requestStructuredAI } from "./ai.js";
import { schedulePrompt } from "./prompts.js";
export async function generateSchedule(
  payload: unknown,
  fetcher: typeof fetch = fetch,
) {
  const { data, provider, model } = await requestStructuredAI(
    payload,
    scheduleGenerationSchema,
    schedulePrompt(),
    fetcher,
    "weekly_mess_schedule",
  );
  return { ...data, provider, model };
}
export function compareMenus(
  active: MenuDay[],
  proposed: MenuDay[],
  explanations: ScheduleChange[] = [],
  revision: MenuDay[] = [],
  previousChanges: ScheduleChange[] = [],
) {
  const changes: ScheduleChange[] = [];
  const significant = new Set<string>();
  for (const day of days)
    for (const mealType of meals) {
      const key = mealType.toLowerCase() as "breakfast";
      const before = active.find((d) => d.day === day)?.[key] ?? [];
      const after = proposed.find((d) => d.day === day)?.[key] ?? [];
      if (normalizeMenu(before) === normalizeMenu(after)) continue;
      const baseline = revision.find((d) => d.day === day)?.[key] ?? before;
      const explanation = explanations.find(
        (c) =>
          c.day === day &&
          c.mealType === mealType &&
          normalizeMenu(c.suggestedMenu) === normalizeMenu(after) &&
          (normalizeMenu(c.previousMenu) === normalizeMenu(before) ||
            normalizeMenu(c.previousMenu) === normalizeMenu(baseline)),
      );
      const retained = previousChanges.find(
        (c) =>
          c.day === day &&
          c.mealType === mealType &&
          c.reason !== UNEXPLAINED_CHANGE_REASON &&
          normalizeMenu(c.suggestedMenu) === normalizeMenu(after),
      );
      if (explanation || retained) significant.add(day + mealType);
      changes.push({
        day,
        mealType,
        previousMenu: before,
        suggestedMenu: after,
        reason:
          explanation?.reason ?? retained?.reason ?? UNEXPLAINED_CHANGE_REASON,
      });
    }
  changes.sort(
    (a, b) =>
      Number(!significant.has(a.day + a.mealType)) -
      Number(!significant.has(b.day + b.mealType)),
  );
  return {
    changes,
    modifiedMeals: changes.length,
    unchangedMeals: 28 - changes.length,
  };
}
