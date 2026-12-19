import { itemAt } from './array';
import type { TimelineData, TimelineDate } from '../types/timeline';
import { dateToDecimalYear, yearLabel, astronomicalYear } from '../domain/time/calendar';
import { formatTimelineDate, RUSSIAN_MONTHS_GEN, RUSSIAN_MONTHS_NOM } from './dateUtils';
import { getPrimaryImage } from './mediaUtils';

export type EditorialStyle = 'exhibition' | 'orbit' | 'atlas';
export interface EditorialEdits {
  heading?: string;
  rubric?: string;
  inks?: Record<string, string>;
  legend?: boolean;
  showDates?: boolean;
  subtitle?: string;
  columns?: number;
  chapterCount?: number;
  color?: boolean;
  startOnly?: boolean;
  photos?: Record<string, string | null | undefined>;
  chapters?: Record<number, string>;
  captions?: Record<number, string>;
  entries?: Record<
    string,
    {
      dates?: { start: TimelineDate; end: TimelineDate | null };
      title?: string;
      note?: string;
      hidden?: boolean;
      color?: boolean;
    }
  >;
}
export function splitEvenly<T>(items: T[], count: number) {
  const n = Math.min(count, items.length);
  return Array.from({ length: n }, (_, i) =>
    items.slice(Math.ceil((i * items.length) / n), Math.ceil(((i + 1) * items.length) / n)),
  );
}
function dateParts(start: TimelineDate, end: TimelineDate | null) {
  const year = yearLabel(astronomicalYear(start));
  const when = (d: TimelineDate) =>
    d.month ? (d.day ? d.day + ' ' + itemAt(RUSSIAN_MONTHS_GEN, d.month - 1) : itemAt(RUSSIAN_MONTHS_NOM, d.month - 1)) : '';
  if (!end) return { year, day: when(start) };
  const last = yearLabel(astronomicalYear(end));
  const day = when(start),
    until = when(end);
  if (last === year) return { year, day: day === until ? day : [day, until].filter(Boolean).join(' – ') };
  return {
    year: year + '–' + last,
    day:
      day || until
        ? [start, end]
            .map((d) => formatTimelineDate({ ...d, hour: null, formatOverride: 'auto' }, 'dd.MM.yyyy'))
            .join(' – ')
        : '',
  };
}
export function editorialLayout(t: TimelineData, style: EditorialStyle, edits: EditorialEdits = {}) {
  const demo = t.isDemo && t.title === 'История освоения космоса';
  const base = [
    ...t.stories.map((s) => ({
      key: 'story:' + s.id,
      source: s,
      description: s.intro,
      photo: getPrimaryImage(s.media)?.url,
      process: false,
    })),
    ...t.processes.map((p) => ({
      key: 'process:' + p.id,
      source: p,
      description: p.description,
      photo: undefined,
      process: true,
    })),
  ];
  const photo = (key: string, auto?: string) =>
    edits.photos?.[key] === undefined ? auto : edits.photos[key] || undefined;
  const all = base
    .map(({ key, source, description, photo: auto, process }) => {
      const change = edits.entries?.[key];
      if (style === 'orbit' && change?.dates) {
        const { start: startDate, end } = change.dates;
        source =
          'description' in source
            ? { ...source, startDate, endDate: end ?? source.endDate }
            : { ...source, startDate, endDate: end };
      }
      const title = change?.title ?? source.title;
      const note =
        change?.note ?? (description.length > 160 ? description.slice(0, 157).trimEnd() + '…' : description);
      const end = edits.startOnly && !process ? null : source.endDate;
      return {
        key,
        process,
        source,
        end,
        ...dateParts(source.startDate, end),
        title,
        name: title.trim() || source.title,
        hidden: !!change?.hidden,
        note,
        image: photo(key, auto),
        auto,
        color: change?.color ?? edits.color ?? (demo && ['st_curiosity', 'st_apollo11'].includes(source.id)),
      };
    })
    .sort((a, b) => dateToDecimalYear(a.source.startDate) - dateToDecimalYear(b.source.startDate));
  const selected = all.filter((s) => !s.hidden);
  const processes = selected.filter((s) => s.process);
  const ids = new Map(processes.map((s, i) => [s.source.id, i + 1]));
  const items = selected.map((s) => {
    const parent = s.process ? s.source.id : 'processId' in s.source ? s.source.processId : undefined;
    const index = parent && ids.get(parent);
    const label = index ? (s.process ? '№ ' + index + ' · ' + s.name : s.name + '  [№ ' + index + ']') : s.name;
    return { ...s, label };
  });
  function rangeOf(part: typeof items) {
    if (!part[0]) return '';
    const from = astronomicalYear(part[0].source.startDate);
    const to = Math.max(...part.map((s) => astronomicalYear(s.end ?? s.source.startDate)));
    return yearLabel(from) + (from === to ? '' : '—' + yearLabel(to));
  }
  const range = rangeOf(items);
  const orbit = style === 'orbit';
  const split = orbit ? t.title.match(/^(.{3,45}?)\.\s+(.+)$/u) : null;
  const title = edits.heading ?? (orbit && demo ? 'Освоение космоса' : (split?.[1] ?? t.title));
  const rubric = edits.rubric ?? (style === 'orbit' ? 'Хронология' : demo ? 'Космонавтика' : 'История');
  const subtitle =
    edits.subtitle ??
    (orbit
      ? (split?.[2] ?? '')
      : demo && items[0]?.source.id === 'st_sputnik' && items.at(-1)?.source.id === 'st_jwst'
        ? 'От первого искусственного спутника до телескопа «Джеймс Уэбб»'
        : t.intro);
  const coverAuto =
    (demo ? items.find((s) => s.source.id === 'st_leonov')?.image : undefined) ||
    t.introImage ||
    items.find((s) => s.image)?.image;
  const chapters = splitEvenly(items, edits.chapterCount ?? Math.ceil(items.length / 5)).map((group, i) => {
    const start = itemAt(group, 0),
      last = itemAt(group, group.length - 1);
    const preset = demo && ['st_sputnik', 'st_salyut', 'st_hubble'][i] === start.source.id;
    const period = t.periods.find(
      (p) =>
        dateToDecimalYear(p.startDate) <= dateToDecimalYear(start.source.startDate) &&
        astronomicalYear(p.endDate) >= astronomicalYear(last.source.startDate),
    );
    const label =
      (preset ? ['Первые полёты', 'Станции и корабли', 'Новые горизонты'][i] : undefined) ||
      period?.title ||
      rangeOf(group);
    const key = 'chapter:' + i;
    const featured =
      (demo && group.find((s) => ['st_apollo11', 'st_mir', 'st_jwst'].includes(s.source.id) && s.image)) ||
      [...group].reverse().find((s) => s.image);
    const image = photo(key, featured?.image);
    const caption = edits.captions?.[i] ?? (image ? all.find((s) => s.image === image)?.name : '') ?? '';
    return { key, group, title: edits.chapters?.[i] ?? label, label, caption, image, auto: featured?.image };
  });
  return {
    all,
    items,
    range,
    rangeOf,
    chapters,
    title,
    heading: title.trim() || t.title || 'Лента',
    rubric,
    subtitle,
    coverAuto,
    cover: photo('cover', orbit ? undefined : coverAuto),
    processCount: processes.length,
  };
}
export type EditorialLayout = ReturnType<typeof editorialLayout>;
