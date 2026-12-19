import type { Story, TimelineData } from '../types/timeline';
import { dateToDecimalYear, yearLabel } from '../domain/time/calendar';
import { processEnd } from '../domain/timeline/processes';
import { placeCards } from './boardLayout';
import { posterBounds, posterWidth } from './posterLayout';
import { processBars } from './posterProcesses';

export const inset = 110;
const axisWidth = posterWidth - inset * 2;
const capacity = 7;

export function chronologyYears(start: number, end: number) {
  const a = Math.floor(start),
    b = Math.floor(end);
  if (a === b) return yearLabel(a);
  return (b <= 0 ? 1 - a : yearLabel(a)) + '–' + yearLabel(b);
}

export function chronologyLayout(timeline: TimelineData) {
  const stories = [...timeline.stories].sort((a, b) => a.sortKey - b.sortKey);
  const bounds = posterBounds(stories, timeline.processes);
  const periods = timeline.periods
    .map((p) => ({
      title: p.title,
      start: dateToDecimalYear(p.startDate),
      end: dateToDecimalYear(p.endDate),
      until: processEnd(p.endDate),
    }))
    .sort((a, b) => a.start - b.start);
  const start = Math.floor(Math.min(bounds.first, ...periods.map((p) => p.start)));
  const last = Math.max(bounds.last, ...periods.map((p) => p.end));
  const span = Math.max(1, Math.max(last, bounds.until) - start);
  const x = (time: number) => inset + ((time - start) / span) * axisWidth;

  // For a sparse side, project the labels onto a row with a fixed separation.
  // Dense sides share columns. Only the captions move, never the date anchors.
  function side(items: Story[]) {
    const groups: { center: number; stories: Story[] }[] = [];
    const width = items.length <= 5 ? Math.min(338, 1540 / Math.max(1, items.length) - 16) : 184;
    if (items.length <= capacity) {
      const scale = axisWidth / span;
      const cards = placeCards(items, start - inset / scale, posterWidth / scale, posterWidth, width, 14, 20);
      for (const { story, left } of cards) groups.push({ center: left + width / 2, stories: [story] });
    } else {
      const stride = (posterWidth - 40) / capacity;
      for (const story of items) {
        const col = Math.min(capacity - 1, Math.floor((x(story.sortKey) - 20) / stride));
        const center = 20 + (col + 0.5) * stride;
        if (groups.at(-1)?.center !== center) groups.push({ center, stories: [] });
        groups.at(-1)!.stories.push(story);
      }
    }
    return groups.map(({ center, stories }) => ({
      center,
      width: stories.length > 1 ? 178 : width,
      events: stories.map((story) => ({ story, anchor: x(story.sortKey) })),
    }));
  }

  const occupied: number[] = [];
  const bands = periods.map((p, i) => {
    const left = x(p.start);
    // Adjacent reigns can share a transition year.
    const transition = periods[i + 1]?.start;
    const boundary = transition === p.end && transition > p.start ? transition : p.until;
    const right = Math.min(posterWidth - inset, x(boundary));
    const labelWidth = Math.max(154, right - left);
    const center = Math.min(posterWidth - labelWidth / 2 - 12, Math.max(12 + labelWidth / 2, (left + right) / 2));
    let row = 0;
    while ((occupied[row] ?? -Infinity) > center - labelWidth / 2 + 0.01) row++;
    occupied[row] = center + labelWidth / 2;
    return { title: p.title, years: chronologyYears(p.start, p.end), left, right, center, labelWidth, row };
  });
  return {
    start,
    span,
    last,
    x,
    bands,
    processes: processBars(timeline.processes, x, inset, posterWidth - inset),
    upper: side(stories.filter((_, i) => i % 2 === 0)),
    lower: side(stories.filter((_, i) => i % 2 === 1)),
  };
}
