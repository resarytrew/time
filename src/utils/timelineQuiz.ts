import type { Story } from '../types/timeline';

export function buildTimelineQuiz(stories: Story[], random = Math.random): Story[] {
  const byDate = [...new Map(stories.filter((story) => Number.isFinite(story.sortKey)).map((story) => [story.sortKey, story])).values()];
  for (let i = byDate.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [byDate[i], byDate[j]] = [byDate[j], byDate[i]];
  }
  return byDate.length >= 3 ? byDate.slice(0, 4) : [];
}
