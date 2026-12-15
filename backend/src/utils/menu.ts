// Ordering, casing and incidental spacing do not make a different meal.
export const normalizeMenu = (items: string[]) =>
  items
    .map((s) => s.trim().toLowerCase().replace(/\s+/g, " "))
    .sort()
    .join(" · ");
export const UNEXPLAINED_CHANGE_REASON =
  "Updated in the proposed plan. Review this meal before applying.";
