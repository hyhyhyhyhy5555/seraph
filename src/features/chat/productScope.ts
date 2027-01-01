import type { Category } from "@/lib/api";

export function subtreeReadyCount(category: Category, field: "aiReadyCount" | "selectionOnlyCount" = "aiReadyCount"): number | undefined {
  let count = category[field];
  if (count === undefined) return undefined;
  for (const child of category.children) {
    const childCount = subtreeReadyCount(child, field);
    if (childCount === undefined) return undefined;
    count += childCount;
  }
  return count;
}

export function requiresProductChoice(category?: Category) {
  if (!category) return false;
  const ready = subtreeReadyCount(category);
  return Boolean(ready && ready === subtreeReadyCount(category, "selectionOnlyCount"));
}
