// 論壇分類樹：後端回傳扁平的分類清單（parentCategoryId 指向上層），新版列表頁的分類選單用
import type { CategoryDto } from "@/types/contents";

export interface CategoryNode extends CategoryDto {
  children: CategoryNode[];
  /** 這個分類與所有子分類的主題數合計 */
  totalTopicCount: number;
}

/**
 * 建立分類樹。上層分類不在清單中（例如上層已停用、資料不完整）時當成最上層；
 * 父分類形成循環的舊資料也不會無限遞迴（循環中的分類當成最上層）。同一層依名稱排序
 */
export const buildCategoryTree = (categories: CategoryDto[]): CategoryNode[] => {
  const nodes = new Map<number, CategoryNode>();
  for (const category of categories) {
    nodes.set(category.id, { ...category, children: [], totalTopicCount: 0 });
  }

  // 從這個分類往上找，若回到自己就是循環
  const inCycle = (id: number): boolean => {
    const seen = new Set<number>();
    let current = nodes.get(id)?.parentCategoryId ?? null;
    while (current != null && nodes.has(current)) {
      if (current === id) return true;
      if (seen.has(current)) return false;
      seen.add(current);
      current = nodes.get(current)?.parentCategoryId ?? null;
    }
    return false;
  };

  const roots: CategoryNode[] = [];
  for (const node of nodes.values()) {
    const parent = node.parentCategoryId != null ? nodes.get(node.parentCategoryId) : undefined;
    if (parent && !inCycle(node.id)) parent.children.push(node);
    else roots.push(node);
  }

  const byName = (a: CategoryNode, b: CategoryNode) => a.name.localeCompare(b.name, "zh-Hant");
  const finish = (list: CategoryNode[]): number => {
    list.sort(byName);
    let sum = 0;
    for (const node of list) {
      node.totalTopicCount = (node.topicCount || 0) + finish(node.children);
      sum += node.totalTopicCount;
    }
    return sum;
  };
  finish(roots);
  return roots;
};

/** 依分類 ID 找名稱（找不到回傳 null） */
export const findCategoryName = (categories: CategoryDto[], id: number | null): string | null =>
  id == null ? null : categories.find((category) => category.id === id)?.name ?? null;
