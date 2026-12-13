import type { Story } from '../types/timeline';

export type StoryTextField = 'title' | 'intro' | 'body';
const limits: Record<StoryTextField, number> = { title: 200, intro: 1200, body: 12000 };

export function replaceStoryText(story: Story, field: StoryTextField, find: string, replacement: string): Story {
  if (!find.trim()) return story;
  const before = story[field];
  const after = before.split(find).join(replacement);
  if (after === before || after.length > limits[field] || (field === 'title' && !after.trim())) return story;
  return { ...story, [field]: after };
}
