import type { Story } from '../types/timeline';

export function copyStory(activeStory: Story, currentUserId: string): Story {
  const suffix = ' (копия)';
  return {
    ...activeStory,
    textState: undefined,
    id: `st_${crypto.randomUUID()}`,
    title: `${activeStory.title.slice(0, 200 - suffix.length)}${suffix}`,
    authorId: currentUserId,
    startDate: { ...activeStory.startDate },
    endDate: activeStory.endDate ? { ...activeStory.endDate } : null,
    tags: [...activeStory.tags],
    media: activeStory.media.map((item) => ({ ...item, id: `m_${crypto.randomUUID()}` })),
  };
}
