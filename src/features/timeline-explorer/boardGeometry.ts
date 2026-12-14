import type { Story, DateFormatPreset, TimelineData } from '../../types/timeline';
import { placeCards } from '../../utils/boardLayout';
import { getPrimaryImage } from '../../utils/mediaUtils';
import { formatDateRange, formatTimelineDate } from '../../utils/dateUtils';
import { dateToDecimalYear } from '../../domain/time/calendar';
import { pixelAt, type TimeViewport } from '../../domain/time/TimeViewport';
import { buildAxisColumns } from '../../utils/timelineMath';
const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(max, x));
export function boardWidth(width: number) {
  const compact = width < 740;
  const labelWidth = compact ? 0 : clamp(width * 0.132, 172, 224);
  const pad = compact ? 16 : 30;
  const inset = compact ? 0 : 48;
  const track = Math.max(1, width - labelWidth - 2 * pad - inset);
  return { compact, labelWidth, pad, inset, track };
}
export function boardGeometry(timeline: TimelineData, window: TimeViewport, width: number) {
  const { compact, labelWidth, pad, inset, track } = boardWidth(width);
  const start = window.start,
    span = window.end - start;
  const x = (t: number) => pixelAt(window, t);
  const gap = compact ? 10 : clamp(track * 0.022, 16, 34);
  const maxSize = timeline.look.spacing === 'compact' ? 200 : timeline.look.spacing === 'wide' ? 286 : 252;
  const size = Math.min(
    track,
    compact ? clamp((track - gap) / 2, 158, 216) : clamp((track - gap * 3) / 4, 172, maxSize),
  );
  const spacious = !compact && timeline.categories.length <= 2 && timeline.look.spacing !== 'compact';
  const rangeStart = Math.max(timeline.startYear, start);
  const rangeEnd = Math.min(timeline.endYear, start + span);
  const columns = buildAxisColumns(start, start + span, Math.max(4, Math.floor(track / (span < 8 ? 78 : 85))));
  const singleYear =
    span < 1.25 &&
    columns
      .filter((c) => c.leftPct >= 0 && c.leftPct < 100)
      .every((c) => Math.floor(c.startYear + 1e-7) === Math.floor(start + span / 2));
  const periods = timeline.periods
    .map((period) => ({
      ...period,
      from: dateToDecimalYear(period.startDate),
      to: dateToDecimalYear(period.endDate),
    }))
    .filter(({ from, to }) => to >= start && from <= start + span)
    .sort((a, b) => a.from - b.from);
  const ends: number[] = [];
  const bands = periods.map((period) => {
    const left = Math.max(0, x(period.from));
    const right = Math.min(track, x(period.to));
    let row = ends.findIndex((end) => end <= left + 1);
    if (row < 0) row = ends.length;
    ends[row] = right;
    return { ...period, left, right, row };
  });

  return {
    compact,
    labelWidth,
    pad,
    inset,
    track,
    gap,
    size,
    spacious,
    x,
    rangeStart,
    rangeEnd,
    columns,
    singleYear,
    bands,
    periodHeight: ends.length * 29,
  };
}
interface LaneMetrics {
  track: number;
  gap: number;
  size: number;
  spacious: boolean;
}
export function layoutLane(
  view: TimeViewport,
  { track, gap, size, spacious }: LaneMetrics,
  stories: Story[],
  categoryId: string,
  categoryIds: Set<string>,
  closedGroups: string[],
  format: DateFormatPreset,
) {
  const start = view.start,
    span = view.end - start;
  const members = stories.filter((s) => (categoryId ? s.categoryId === categoryId : !categoryIds.has(s.categoryId)));

  const groupKey = (s: Story) => JSON.stringify([categoryId, s.groupName]);
  const grouped = new Map<string, Story[]>();
  const shown = members.filter((s) => {
    if (!s.groupName) return true;
    const id = groupKey(s);
    const group = grouped.get(id) ?? [];
    group.push(s);
    grouped.set(id, group);
    return !closedGroups.includes(id);
  });
  const visibleCount = shown.filter((s) => s.sortKey >= start && s.sortKey <= start + span).length;
  const cardWidth =
    spacious && visibleCount <= 3
      ? Math.max(size, Math.min(296, (track + gap) / Math.max(1, visibleCount) - gap))
      : size;
  const cards = placeCards(shown, start, span, track, cardWidth, gap);
  const rows = Math.max(1, (cards.at(-1)?.row ?? 0) + 1);

  const groups = [...grouped].map(([id, group]) => ({
    id,
    group,
    from: Math.min(...group.map((s) => s.sortKey)),
    to: Math.max(...group.map((s) => (s.endDate ? dateToDecimalYear(s.endDate) : s.sortKey))),
  }));
  const rendered = cards.map(({ story, anchor, left, row }, index) => {
    const next = cards[index + 1];
    const image = getPrimaryImage(story.media);
    const date = formatDateRange(story.startDate, story.endDate, format);
    const shortDate = span > 10 && format === 'auto' && !story.startDate.formatOverride;
    const year = formatTimelineDate({ ...story.startDate, hour: null }, 'yyyy');
    const label = shortDate
      ? year +
        (story.endDate && (story.endDate.year !== story.startDate.year || story.endDate.era !== story.startDate.era)
          ? ' – ' + formatTimelineDate({ ...story.endDate, hour: null }, 'yyyy')
          : '')
      : date;
    const roomLeft = (next?.row === row ? next.left : track + gap) - gap;
    const extra = spacious && image ? clamp(roomLeft - left - cardWidth, 0, 112) : 0;
    const pin = clamp(anchor, left + 17, left + cardWidth + extra - 17);

    return { story, anchor, left, row, image, date, label, pin, width: cardWidth + extra };
  });
  return { members, groups, cards: rendered, rows };
}
