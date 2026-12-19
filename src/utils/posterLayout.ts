import { itemAt } from './array';
import type { DateFormatPreset, HistoricalProcess, Story, TimelineData } from '../types/timeline';
import { dateToDecimalYear, yearLabel } from '../domain/time/calendar';
import { processEnd } from '../domain/timeline/processes';
import { placeCards } from './boardLayout';
import { formatTimelineDate, processDates } from './dateUtils';
import { getPrimaryImage } from './mediaUtils';
import { demoPoster } from '../data/demoPoster';

import type { EditorialStyle, EditorialEdits } from './editorialLayout';
import type { ScaleStyle, ScaleEdits } from './scaleLayout';
export type PosterStyle = 'classic' | 'magazine' | 'chronology' | EditorialStyle | ScaleStyle;
export type PhotoSlot = 'cover' | number;
export interface MagazineEdits {
  titles?: Record<number, string>;
  // An absent override uses the automatic selection. Null explicitly hides the image.
  images?: Partial<Record<PhotoSlot, string | null>>;
}
export interface PosterEdits extends MagazineEdits {
  scale?: ScaleEdits;
  editorial?: EditorialEdits;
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

export function posterBounds(stories: Story[], processes: HistoricalProcess[]) {
  if (!stories.length && !processes.length) throw Error('Сначала добавьте события или исторические процессы.');
  const first = Math.min(
    ...stories.map((s) => s.sortKey),
    ...processes.map((p) => dateToDecimalYear(p.startDate)),
  );
  const last = Math.max(
    ...stories.map((s) => (s.endDate ? dateToDecimalYear(s.endDate) : s.sortKey)),
    ...processes.map((p) => dateToDecimalYear(p.endDate)),
  );
  // Include all of the last month/year in the geometry, but never label it as the following year.
  const until = Math.max(last, ...processes.map((p) => processEnd(p.endDate)));
  return { first, last, until };
}

export function posterRange(stories: Story[], processes: HistoricalProcess[] = []) {
  const { first, last, until } = posterBounds(stories, processes);
  const span = Math.max(1, (until - first) * 1.08);
  const start = (first + until - span) / 2;
  return { start, span, label: years(first, last) };
}

export function posterLanes(timeline: TimelineData) {
  const { start, span } = posterRange(timeline.stories, timeline.processes);
  const groups = timeline.categories.map((c) => ({
    ...c,
    stories: [] as Story[],
    processes: [] as HistoricalProcess[],
  }));
  const fallback = { id: '', title: 'Без категории', color: '#adc1de', stories: [] as Story[], processes: [] as HistoricalProcess[] };
  groups.push(fallback);
  const lanes = new Map(groups.map((c) => [c.id, c]));
  const laneFor = (id: string) => lanes.get(id) ?? fallback;
  const parents = new Map(timeline.processes.map((p) => [p.id, p]));
  for (const p of timeline.processes) laneFor(p.categoryId).processes.push(p);
  for (const story of timeline.stories) {
    const parent = story.processId ? parents.get(story.processId) : undefined;
    laneFor(parent?.categoryId ?? story.categoryId).stories.push(story);
  }
  return groups
    .filter((c) => c.stories.length || c.processes.length)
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
              Math.abs(left + width / 2 - anchor) > width * 1.1 ||
              (j > 0 && anchor - itemAt(cards, j - 1).anchor < (category.processes.length ? 39 : 18)),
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
  // A process and all its children form one indivisible section. Empty
  // processes are sections too, so no artificial events are needed.
  const sections: {
    process?: HistoricalProcess;
    stories: Story[];
    start: number;
    end: number;
    categoryId: string;
  }[] = timeline.processes.map((process) => ({
    process,
    stories: [],
    start: dateToDecimalYear(process.startDate),
    end: dateToDecimalYear(process.endDate),
    categoryId: process.categoryId,
  }));
  const members = new Map(sections.map((s) => [s.process!.id, s.stories]));
  for (const story of stories) {
    const children = story.processId ? members.get(story.processId) : undefined;
    if (children) children.push(story);
    else
      sections.push({ stories: [story], start: story.sortKey, end: story.sortKey, categoryId: story.categoryId });
  }
  sections.sort((a, b) => a.start - b.start);
  const count = Math.min(4, sections.length);
  const chapters = Array.from({ length: count }, (_, i) => {
    const parts = sections.slice(
      Math.floor((i * sections.length) / count),
      Math.floor(((i + 1) * sections.length) / count),
    );
    const group = parts.flatMap((s) => s.stories);
    const first = itemAt(parts, 0);
    const last = Math.max(...parts.map((p) => p.end));
    const single = parts.length === 1 ? first.process : undefined;
    const period = timeline.periods.find(
      (p) => dateToDecimalYear(p.startDate) <= first.start && processEnd(p.endDate) > last,
    );
    const category = parts.every((s) => s.categoryId === first.categoryId)
      ? timeline.categories.find((c) => c.id === first.categoryId)
      : undefined;
    const ids = group.map((s) => s.id).join(',');
    const preset = timeline.isDemo ? demoPoster.sections.find((s) => s.ids === ids) : undefined;
    const title = single?.title || preset?.title || period?.title || category?.title;
    const photos = group.map((s) => getPrimaryImage(s.media)?.url).filter((url): url is string => !!url);
    if (preset?.lastPhoto) photos.reverse();
    return {
      title,
      range: single ? processDates(single) : years(first.start, last),
      stories: group,
      photos,
      sections: parts,
    };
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
    chapters: chapters.map((chapter, i) => {
      const title = edits.titles?.[i]?.trim() || chapter.title;
      const sections = chapter.sections.map((section, index) => {
        const name = timeline.categories.find((c) => c.id === section.categoryId)?.title;
        const repeated = index > 0 && chapter.sections[index - 1]?.categoryId === section.categoryId;
        return { ...section, category: repeated || name === title ? undefined : name };
      });
      return { ...chapter, sections, defaultTitle: chapter.title, title, photos: images(i, chapter.photos) };
    }),
  };
}

export function posterDimensions(height: number) {
  if (height > 15500)
    throw Error('Слишком большой плакат для одного PNG. Список событий можно распечатать в PDF.');
  const scale = Math.min(3840 / posterWidth, 15500 / height, Math.sqrt(28000000 / (height * posterWidth)));
  return { width: Math.floor(posterWidth * scale), height: Math.floor(height * scale) };
}
