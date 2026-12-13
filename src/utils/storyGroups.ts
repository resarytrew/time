import type { Story } from '../types/timeline';

export function normalizeStoryGroup(value: unknown): string {
  return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').slice(0, 80).trimEnd() : '';
}

export function groupCategoryStories(stories: Story[], categoryId: string, ids: ReadonlySet<string>, name: string): Story[] {
  const groupName = normalizeStoryGroup(name);
  return stories.map((story) => story.categoryId === categoryId && ids.has(story.id) && (story.groupName || '') !== groupName
    ? { ...story, groupName } : story);
}
