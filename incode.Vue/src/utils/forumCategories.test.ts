import { describe, expect, it } from "vitest";
import { buildCategoryTree, findCategoryName } from "./forumCategories";
import type { CategoryDto } from "@/types/contents";

const cat = (id: number, name: string, parentCategoryId: number | null, topicCount = 0): CategoryDto => ({
  id, name, parentCategoryId, description: null, topicCount, postCount: 0,
});

describe("buildCategoryTree", () => {
  it("依 parentCategoryId 建樹並加總子分類的主題數", () => {
    const tree = buildCategoryTree([cat(1, "電影", null, 2), cat(2, "影評", 1, 3), cat(3, "閒聊", null, 1), cat(4, "短評", 2, 4)]);
    expect(tree.map((n) => n.name)).toEqual(["電影", "閒聊"].sort((a, b) => a.localeCompare(b, "zh-Hant")));
    const movie = tree.find((n) => n.id === 1)!;
    expect(movie.children.map((n) => n.id)).toEqual([2]);
    expect(movie.children[0].children.map((n) => n.id)).toEqual([4]);
    expect(movie.totalTopicCount).toBe(9);
  });

  it("上層不在清單中的分類當成最上層", () => {
    const tree = buildCategoryTree([cat(2, "孤兒", 99)]);
    expect(tree.map((n) => n.id)).toEqual([2]);
  });

  it("父分類循環不會無限遞迴", () => {
    const tree = buildCategoryTree([cat(1, "A", 2), cat(2, "B", 1)]);
    expect(tree.map((n) => n.id).sort()).toEqual([1, 2]);
  });
});

describe("findCategoryName", () => {
  it("找名稱", () => {
    expect(findCategoryName([cat(1, "電影", null)], 1)).toBe("電影");
    expect(findCategoryName([cat(1, "電影", null)], 2)).toBeNull();
    expect(findCategoryName([], null)).toBeNull();
  });
});
