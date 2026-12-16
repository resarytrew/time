import type { HistoricalProcess, Story } from '../../types/timeline';
import { containsStory } from '../../domain/timeline/processes';
import { shiftStory } from '../../utils/boardLayout';

export type BoardItem = { kind: 'story'; story: Story } | { kind: 'process'; process: HistoricalProcess };

export interface BoardDrag {
  item: BoardItem;
  x: number;
  y: number;
  dx: number;
  categoryId?: string;
  processId?: string;
}

// Only a free card dropped on the timeline moves in time. A process is a
// membership target, even when the pointer is over one of its child cards.
export function storyDrop(
  story: Story,
  categoryId: string | undefined,
  target: HistoricalProcess | undefined,
  years: number,
  span: number,
) {
  if (categoryId === undefined) return { action: 'cancel', story } as const;
  if (target) {
    if (target.id === story.processId) return { action: 'same', story } as const;
    if (!containsStory(target, story)) return { action: 'outside', story } as const;
    return { action: 'attach', story: { ...story, categoryId: target.categoryId, processId: target.id } } as const;
  }
  if (story.processId) {
    const next = { ...story, categoryId };
    delete next.processId;
    return { action: 'detach', story: next } as const;
  }
  const next = shiftStory(story, years, categoryId, span);
  return { action: 'move', story: next } as const;
}
