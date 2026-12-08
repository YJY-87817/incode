/** 分頁列要顯示的頁碼（以目前頁為中心，最多 maxDisplay 個；只有一頁時為空陣列） */
export const buildDisplayPages = (
  currentPage: number,
  totalPages: number,
  maxDisplay = 5,
): number[] => {
  const pages: number[] = [];
  if (totalPages <= 1) return pages;

  let start = Math.max(1, currentPage - Math.floor(maxDisplay / 2));
  const end = Math.min(totalPages, start + maxDisplay - 1);

  if (end - start < maxDisplay - 1) {
    start = Math.max(1, end - maxDisplay + 1);
  }

  for (let index = start; index <= end; index += 1) {
    pages.push(index);
  }

  return pages;
};
