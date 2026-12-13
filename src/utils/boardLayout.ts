import type { Story, TimelineDate } from '../types/timeline';
import { dateToDecimalYear, validDate } from './dateUtils';

export interface CardPosition {
  story: Story;
  anchor: number;
  left: number;
  row: number;
}

// Project each batch onto a row with a fixed minimum separation. Joining
// adjacent blocks keeps crowded dates close to their true positions.
export function placeCards(stories: Story[], start: number, span: number, width: number, size: number, gap: number) {
  // A row sized to fit exactly can be a fraction of a pixel short after division.
  const capacity = Math.max(1, Math.floor((width + gap + 1e-7) / (size + gap)));
  const visible = stories
    .filter((s) => s.sortKey >= start && s.sortKey <= start + span)
    .sort((a, b) => a.sortKey - b.sortKey);
  const cards: CardPosition[] = [];
  for (let offset = 0; offset < visible.length; offset += capacity) {
    const batch = visible.slice(offset, offset + capacity);
    const stride = size + gap;
    const limit = Math.max(0, width - batch.length * stride + gap);
    const blocks: { value: number; count: number }[] = [];
    const anchors = batch.map((s) => ((s.sortKey - start) / span) * width);
    anchors.forEach((x, i) => {
      let value = x - size / 2 - i * stride;
      let count = 1;
      while (blocks.length && blocks[blocks.length - 1].value > value) {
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
          story: batch[i],
          anchor: anchors[i],
          row: offset / capacity,
          left: i * stride + Math.min(limit, Math.max(0, value)),
        });
      }
    }
  }
  return cards;
}

export function cursorDate(position: number, span: number): TimelineDate {
  const year = Math.floor(position);
  const part = Math.max(0, Math.min(371, Math.floor((position - year) * 372 + 1e-7)));
  const date: TimelineDate = { year: Math.abs(year) || 1, era: year < 0 ? 'BC' : 'AD' };
  if (span <= 25) date.month = 1 + Math.floor(part / 31);
  if (span <= 1.2) {
    date.day = 1 + (part % 31);
    while (date.day > 1 && !validDate(date)) date.day--;
  }
  return date;
}

export function shiftStory(story: Story, years: number, categoryId: string, span = 100): Story {
  const shift = (date: TimelineDate): TimelineDate => {
    const signed = date.era === 'BC' ? -date.year : date.year;
    const steps = span <= 1.2 ? 372 : span <= 25 ? 12 : 1;
    const offset = Math.round(years * steps) / steps;
    if (!offset) return date;
    const position = signed + ((date.month ?? 1) - 1) / 12 + ((date.day ?? 1) - 1) / 372 + offset;
    const moved = { ...date, ...cursorDate(position, span) };
    if (moved.day && moved.month && !validDate(moved)) {
      while (moved.day > 1 && !validDate(moved)) moved.day--;
    }
    return moved;
  };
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
