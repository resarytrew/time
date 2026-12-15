import type { Story } from '../../types/timeline';

export function filterStories(
  stories: Story[],
  hiddenCategoryIds: string[],
  searchQuery: string,
  matches?: Set<string>,
) {
  const q = searchQuery.trim().toLowerCase();
  return stories.filter((s) => {
    if (hiddenCategoryIds.includes(s.categoryId)) return false;
    if (!q || (s.processId && matches?.has(s.processId))) return true;
    return (
      s.title.toLowerCase().includes(q) ||
      s.intro.toLowerCase().includes(q) ||
      s.body.toLowerCase().includes(q) ||
      s.groupName?.toLowerCase().includes(q) ||
      String(s.startDate.year).includes(q) ||
      s.tags.some((t) => t.toLowerCase().includes(q))
    );
  });
}
