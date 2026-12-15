import type { DateFormatPreset, Story, TimelineData } from '../types/timeline';
import { dateToDecimalYear, yearLabel } from '../domain/time/calendar';
import { processEnd } from '../domain/timeline/processes';
import { placeCards } from './boardLayout';
import { formatTimelineDate } from './dateUtils';
import { getPrimaryImage } from './mediaUtils';
import { demoPoster } from '../data/demoPoster';

export type PosterStyle = 'classic' | 'magazine' | 'chronology';
export type PhotoSlot = 'cover' | number;
export interface MagazineEdits {
  titles?: Record<number, string>;
  // An absent override uses the automatic selection. Null explicitly hides the image.
  images?: Partial<Record<PhotoSlot, string | null>>;
}
export interface PosterEdits extends MagazineEdits {
  eventImages?: ReadonlyMap<string, string>;
}
export const posterWidth = 1600;
export const trackLeft = 234;
export const trackWidth = posterWidth - trackLeft - 26;

export function posterDate(story: Story, format: DateFormatPreset) {
  const { startDate: a, endDate: b } = story;
  const from = formatTimelineDate({ ...a, hour: null }, format);
  if (!b) return from;
  const to = formatTimelineDate({ ...b, hour: null }, format);
  if (from === to) return from;
  const full = (override?: DateFormatPreset | null) =>
    ['auto', 'd MMMM yyyy'].includes(override && override !== 'auto' ? override : format);
  if (
    a.day &&
    b.day &&
    a.month === b.month &&
    a.year === b.year &&
    a.era === b.era &&
    full(a.formatOverride) &&
    full(b.formatOverride)
  )
    return a.day + '–' + to;
  return from + ' – ' + to;
}

function years(first: number, last: number) {
  const a = Math.floor(first);
  const b = Math.floor(last);
  return a === b ? yearLabel(a) : yearLabel(a) + '–' + yearLabel(b);
}

export function posterRange(stories: Story[]) {
  if (!stories.length) throw Error('Сначала добавьте события.');
  const first = Math.min(...stories.map((s) => s.sortKey));
  const last = Math.max(...stories.map((s) => (s.endDate ? dateToDecimalYear(s.endDate) : s.sortKey)));
  const span = Math.max(1, (last - first) * 1.08);
  const start = (first + last - span) / 2;
  return { start, span, label: years(first, last) };
}

export function posterLanes(timeline: TimelineData) {
  const { start, span } = posterRange(timeline.stories);
  const members = new Map(timeline.categories.map((c) => [c.id, [] as Story[]]));
  const other: Story[] = [];
  for (const story of timeline.stories) (members.get(story.categoryId) ?? other).push(story);
  const groups = timeline.categories.map((c) => ({ ...c, stories: members.get(c.id)! }));
  if (other.length) groups.push({ id: '', title: 'Без категории', color: '#adc1de', stories: other });
  return groups
    .filter((c) => c.stories.length)
    .map(({ stories, ...category }) => {
      stories.sort((a, b) => a.sortKey - b.sortKey);
      const rows = [];
      // Keep the ruler linear. When adjacent events are too dense for short
      // leaders, start another row instead of moving a dot away from its date.
      for (let i = 0; i < stories.length;) {
        let count = Math.min(4, stories.length - i);
        const width = count === 4 ? 318 : 406;
        const batch = () => placeCards(stories.slice(i, i + count), start, span, trackWidth, width, 18);
        let cards = batch();
        while (
          count > 1 &&
          cards.some(
            ({ left, anchor }, j) =>
              Math.abs(left + width / 2 - anchor) > width * 1.1 || (j > 0 && anchor - cards[j - 1].anchor < 18),
          )
        ) {
          count--;
          cards = batch();
        }
        rows.push({ width, cards });
        i += count;
      }
      return { ...category, rows };
    });
}

export function posterChapters(timeline: TimelineData) {
  const stories = [...timeline.stories].sort((a, b) => a.sortKey - b.sortKey);
  const count = Math.min(4, stories.length);
  const chapters = Array.from({ length: count }, (_, i) => {
    const group = stories.slice(
      Math.floor((i * stories.length) / count),
      Math.floor(((i + 1) * stories.length) / count),
    );
    const first = group[0];
    const last = group[group.length - 1];
    const period = timeline.periods.find(
      (p) => dateToDecimalYear(p.startDate) <= first.sortKey && processEnd(p.endDate) > last.sortKey,
    );
    const category = group.every((s) => s.categoryId === first.categoryId)
      ? timeline.categories.find((c) => c.id === first.categoryId)
      : undefined;
    const ids = group.map((s) => s.id).join(',');
    const preset = timeline.isDemo ? demoPoster.sections.find((s) => s.ids === ids) : undefined;
    const title = preset?.title || period?.title || category?.title;
    const photos = group.map((s) => getPrimaryImage(s.media)?.url).filter((url): url is string => !!url);
    if (preset?.lastPhoto) photos.reverse();
    return { title, range: years(first.sortKey, last.sortKey), stories: group, photos };
  });
  return chapters.map((chapter, i) => ({
    ...chapter,
    title:
      chapter.title && chapters.filter((c) => c.title === chapter.title).length === 1
        ? chapter.title
        : 'Глава ' + (i + 1),
  }));
}

export function magazineLayout(timeline: TimelineData, edits: MagazineEdits = {}) {
  const chapters = posterChapters(timeline);
  const images = (slot: PhotoSlot, defaults: string[]) => {
    const selected = edits.images?.[slot];
    if (selected === undefined) return defaults;
    return selected ? [selected] : [];
  };
  const demo = timeline.isDemo && timeline.introImage === demoPoster.originalCover;
  const covers = images(
    'cover',
    [
      demo ? demoPoster.panoramicCover : '',
      timeline.introImage,
      ...chapters.flatMap((c) => c.photos.slice(1, 2)),
      ...chapters.flatMap((c) => c.photos.slice(0, 1)),
    ].filter(Boolean),
  );
  return {
    covers,
    chapters: chapters.map((chapter, i) => ({
      ...chapter,
      defaultTitle: chapter.title,
      title: edits.titles?.[i]?.trim() || chapter.title,
      photos: images(i, chapter.photos),
    })),
  };
}

export function posterDimensions(height: number) {
  if (height > 15500) throw Error('Слишком много событий для одного PNG. Выберите печать в PDF.');
  const scale = Math.min(3840 / posterWidth, 15500 / height, Math.sqrt(28000000 / (height * posterWidth)));
  return { width: Math.floor(posterWidth * scale), height: Math.floor(height * scale) };
}
