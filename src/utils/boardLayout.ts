import { itemAt } from './array';
import type { Story, TimelineDate } from '../types/timeline';
import { dateToDecimalYear, shiftDate } from '../domain/time/calendar';
export {cursorDate} from '../domain/time/calendar';

export interface CardPosition {
  story: Story;
  anchor: number;
  left: number;
  row: number;
}

// Project each batch onto a row with a fixed minimum separation. Joining
// adjacent blocks keeps crowded dates close to their true positions.
export function placeCards(stories: Story[], start: number, span: number, width: number, size: number, gap: number, inset = 0) {
  // A row sized to fit exactly can be a fraction of a pixel short after division.
  const capacity = Math.max(1, Math.floor((width - 2 * inset + gap + 1e-7) / (size + gap)));
  const visible = stories
    .filter((s) => s.sortKey >= start && s.sortKey <= start + span)
    .sort((a, b) => a.sortKey - b.sortKey);
  const cards: CardPosition[] = [];
  for (let offset = 0; offset < visible.length; offset += capacity) {
    const batch = visible.slice(offset, offset + capacity);
    const stride = size + gap;
    const limit = Math.max(0, width - 2 * inset - batch.length * stride + gap);
    const blocks: { value: number; count: number }[] = [];
    const anchors = batch.map((s) => ((s.sortKey - start) / span) * width);
    anchors.forEach((x, i) => {
      let value = x - inset - size / 2 - i * stride;
      let count = 1;
      while ((blocks.at(-1)?.value ?? -Infinity) > value) {
        const prev = blocks.pop()!;
        value = (value * count + prev.value * prev.count) / (count + prev.count);
        count += prev.count;
      }
      blocks.push({ value, count });
    });
    let i = 0;
    for (const { value, count } of blocks) {
      for (let j = 0; j < count; j++, i++) {
        cards.push({
          story: itemAt(batch, i),
          anchor: itemAt(anchors, i),
          row: offset / capacity,
          left: inset + i * stride + Math.min(limit, Math.max(0, value)),
        });
      }
    }
  }
  return cards;
}

export function shiftStory(story: Story, years: number, categoryId: string, span = 100): Story {
const shift=(date:TimelineDate)=>shiftDate(date,years,span);
  const startDate = shift(story.startDate);
  return {
    ...story,
    startDate,
    endDate: story.endDate && shift(story.endDate),
    sortKey: dateToDecimalYear(startDate),
    categoryId,
    ...(categoryId !== story.categoryId && story.groupName ? { groupName: '' } : {}),
  };
}
