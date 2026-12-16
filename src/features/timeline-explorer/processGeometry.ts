import type { HistoricalProcess, Story } from '../../types/timeline';
import { dateToDecimalYear } from '../../domain/time/calendar';
import { pixelAt, type TimeViewport } from '../../domain/time/TimeViewport';
import { processEnd } from '../../domain/timeline/processes';
import { placeCards } from '../../utils/boardLayout';

export function processGeometry(process: HistoricalProcess, view: TimeViewport) {
  const from = dateToDecimalYear(process.startDate);
  const to = processEnd(process.endDate);
  if (from >= view.end || to <= view.start) return null;
  const start = Math.max(from, view.start);
  const end = Math.min(to, view.end);
  const left = pixelAt(view, start);
  const width = Math.min(view.widthPx - left, (end - start) * view.scale);
  // A short interval keeps a readable label, while its axis stays at true scale.
  const box = Math.min(view.widthPx, Math.max(292, width));
  const offset = Math.min(left, view.widthPx - box);
  return { from, to, start, end, width, left, box, offset, detailed: width >= 320 };
}

export function processCards(stories: Story[], start: number, end: number, width: number) {
  if (!stories.length) return [];
  // Keep short captions on a single rail when possible. Longer text and
  // precise dates get enough room to wrap without squeezing the year.
  const brief = stories.every((s) => s.title.length <= 24 && !s.startDate.month && !s.endDate && !s.media.length);
  const minCard = brief ? 134 : 182;
  const gap = 10,
    inset = 12;
  const room = width - 2 * inset;
  const capacity = Math.max(1, Math.floor((room + gap) / (minCard + gap)));
  const rows = Math.ceil(stories.length / capacity);
  const size = Math.min(240, (room + gap) / Math.ceil(stories.length / rows) - gap);
  // Distribute neighbouring dates over rows to keep stems close to the date pins.
  const batches: Story[][] = Array.from({ length: rows }, () => []);
  [...stories].sort((a, b) => a.sortKey - b.sortKey).forEach((story, i) => batches[i % rows].push(story));
  return batches.flatMap((batch, row) =>
    placeCards(batch, start, end - start, width, size, gap, inset).map((card) => ({
      ...card,
      row,
      size,
      pin: Math.max(card.left + 12, Math.min(card.left + size - 12, card.anchor)),
    })),
  );
}
