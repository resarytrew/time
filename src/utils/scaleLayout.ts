import { itemAt } from './array';
import type { TimelineData, TimelineDate } from '../types/timeline';
import { astronomicalYear, dateToDecimalYear, yearLabel, yearDate, validDate } from '../domain/time/calendar';
import { processEnd } from '../domain/timeline/processes';
import { getPrimaryImage } from './mediaUtils';
import { formatTimelineDate, parseSmartDateInput, RUSSIAN_MONTHS_GEN, RUSSIAN_MONTHS_NOM } from './dateUtils';

export type ScaleStyle = 'modernism' | 'contrast' | 'engraving';
export type ScaleEntryEdit = {
  title?: string;
  hidden?: boolean;
  dates?: { start: TimelineDate; end: TimelineDate | null };
};
function parseScaleDate(input: string) {
  const time = input.trim().match(/,\s*(\d{1,2}):(\d{2})$/);
  if (!time) return parseSmartDateInput(input);
  const date = parseSmartDateInput(input.trim().slice(0, time.index));
  if (!date) return null;
  const parsed = { ...date, hour: Number(time[1]), minute: Number(time[2]) };
  return validDate(parsed) ? parsed : null;
}
export function scaleDates(start: string, end: string, required: boolean) {
  const a = parseScaleDate(start),
    b = parseScaleDate(end);
  if (!a || (!b && (required || end.trim())) || (b && processEnd(b) <= dateToDecimalYear(a))) return null;
  return { start: a, end: b };
}
export interface ScaleEdits {
  heading?: string;
  entries?: Record<string, ScaleEntryEdit>;
  photos?: Record<string, string | null | undefined>;
  noImages?: boolean;
  color?: boolean;
  yearsOnly?: boolean;
  perRow?: number;
  plates?: boolean;
}
const samples = [
  'st_sputnik',
  'st_gagarin',
  'st_leonov',
  'st_apollo11',
  'st_voyager',
  'st_hubble',
  'st_iss',
  'st_jwst',
];
function years(a: number, b: number) {
  return yearLabel(a) + (a === b ? '' : '–' + yearLabel(b));
}
function short(d: TimelineDate) {
  const time =
    d.hour == null
      ? ''
      : ', ' + String(d.hour).padStart(2, '0') + ':' + String(d.minute ?? 0).padStart(2, '0');
  return !d.month
    ? time.slice(2)
    : d.day
      ? d.day + ' ' + RUSSIAN_MONTHS_GEN[d.month - 1] + time
      : RUSSIAN_MONTHS_NOM[d.month - 1] + time;
}
export function scaleLayout(t: TimelineData, edits: ScaleEdits = {}) {
  const demo = t.isDemo && t.stories.some((s) => s.id === 'st_sputnik');
  function entry(
    kind: 'story' | 'period' | 'process',
    s: { id: string; title: string; startDate: TimelineDate; endDate: TimelineDate | null },
  ) {
    const key = kind + ':' + s.id;
    const edit = edits.entries?.[key];
    const a = edit?.dates?.start ?? s.startDate,
      b = edit?.dates ? edit.dates.end : s.endDate;
    const year = years(astronomicalYear(a), astronomicalYear(b ?? a));
    const precise = (d: TimelineDate) => formatTimelineDate({ ...d, formatOverride: 'auto' }, 'dd.MM.yyyy');
    const date = precise(a) + (b && precise(a) !== precise(b) ? ' – ' + precise(b) : '');
    const day = edits.yearsOnly
      ? ''
      : b && astronomicalYear(a) !== astronomicalYear(b)
        ? a.month || b.month
          ? date
          : ''
        : [...new Set([short(a), b ? short(b) : ''].filter(Boolean))].join(' – ');
    return {
      key,
      kind,
      year,
      day,
      date,
      startText: precise(a),
      endText: b ? precise(b) : '',
      from: dateToDecimalYear(a),
      until: b ? processEnd(b) : dateToDecimalYear(a),
      title: edit?.title ?? s.title,
      name: edit?.title?.trim() || s.title,
      hidden: !!edit?.hidden,
    };
  }
  const picture = (key: string, auto?: string) =>
    edits.photos?.[key] === undefined ? auto : edits.photos[key] || undefined;
  const byDate = (a: { from: number }, b: { from: number }) => a.from - b.from;
  const stories = t.stories
    .map((s) => {
      const e = entry('story', s),
        auto = getPrimaryImage(s.media)?.url;
      return { ...e, auto, image: picture(e.key, auto), plate: demo ? samples.indexOf(s.id) : -1 };
    })
    .sort(byDate);
  const periods = t.periods.map((p) => entry('period', p)).sort(byDate);
  const processes = t.processes.map((p) => entry('process', p)).sort(byDate);
  const spans = [...periods, ...processes].filter((e) => !e.hidden);
  const events = stories.filter((e) => !e.hidden);
  const all = [...events, ...spans];
  const start = all.length ? Math.floor(Math.min(...all.map((e) => e.from))) : 0;
  const end = all.length
    ? Math.max(...all.map((e) => Math.max(Math.floor(e.from) + 1, Math.ceil(e.until - 1e-9))))
    : 1;
  const coverAuto = t.introImage || events.find((e) => e.image)?.image;
  return {
    demo,
    heading: edits.heading ?? t.title,
    events,
    stories,
    spans,
    periods,
    processes,
    start,
    end,
    range: years(start, end - 1),
    empty: !all.length,
    coverAuto,
    cover: picture('cover', coverAuto),
  };
}
export type ScaleModel = ReturnType<typeof scaleLayout>;
type Span = ScaleModel['spans'][number];
export function scaleRows(m: ScaleModel, count: number) {
  // Split at whole years. Dense rows sharing a year repeat that year at the boundary.
  const n = Math.max(1, Math.ceil(m.events.length / count));
  let start = m.start;
  return Array.from({ length: n }, (_, i) => {
    const lo = Math.ceil((i * m.events.length) / n),
      hi = Math.ceil(((i + 1) * m.events.length) / n);
    const events = m.events.slice(lo, hi);
    const last = events.at(-1)?.from,
      next = m.events[hi]?.from;
    let end = m.end;
    if (next !== undefined && last !== undefined) {
      end = Math.floor(last) + 1;
      if (Math.floor(next) > Math.floor(last) + 1) end = Math.round((last + next) / 2);
    }
    const row = { start, end, events };
    start = next === undefined ? end : Math.min(end, Math.floor(next));
    return row;
  });
}
export type ScaleRow = ReturnType<typeof scaleRows>[number];
// Coincident events share one date on the scale. Preserve distinct precision
// (e.g. a year-only date and January 1st) unless only years are requested.
export function eventColumns(row: ScaleRow) {
  const columns: { from: number; label: string; indices: [number, ...number[]] }[] = [];
  row.events.forEach((e, i) => {
    const label = e.day ? e.date : e.year;
    const previous = columns.at(-1);
    if (previous && previous.from === e.from && previous.label === label) previous.indices.push(i);
    else columns.push({ from: e.from, label, indices: [i] });
  });
  return columns;
}
// Balance the rows, then split dense clusters before captions would have
// to move away from their dates. Opposite sides can share the same x.
export function eventRows(model: ScaleModel, limit: number, length: number, minimum: number) {
  if (!Number.isInteger(limit) || limit < 1) throw Error('Укажите число событий на шкале.');
  const rows: ScaleRow[] = [];
  const append = (events: ScaleRow['events']) => {
    if (!events[0]) return;
    const row = { events, start: Math.floor(events[0].from), end: Math.floor(events.at(-1)!.from) + 1 };
    const cols = eventColumns(row);
    const span = cols.at(-1)!.from - itemAt(cols, 0).from;
    const crowded = cols.some((c, i) => i >= 2 && (c.from - itemAt(cols, i - 2).from) * length < minimum * span);
    if (crowded || (span === 0 && cols.length > 2)) {
      const cut = itemAt(cols, Math.floor(cols.length / 2)).indices[0];
      append(events.slice(0, cut));
      append(events.slice(cut));
    } else rows.push(row);
  };
  // Keep equal dates together at a row boundary when the group fits.
  for (let start = 0; start < model.events.length;) {
    const remaining = model.events.length - start;
    const target = Math.ceil(remaining / Math.ceil(remaining / limit));
    const slice = model.events.slice(start, start + limit + 1);
    const boundaries = eventColumns({ ...model, events: slice })
      .slice(1)
      .map((c) => c.indices[0]);
    if (remaining <= limit) boundaries.push(remaining);
    const count =
      boundaries.sort((a, b) => Math.abs(a - target) - Math.abs(b - target))[0] ?? Math.min(remaining, limit);
    append(slice.slice(0, count));
    start += count;
  }
  return rows;
}
export function ruler(row: ScaleRow, length: number) {
  const { start, end } = row;
  const span = end - start;
  const at = (d: number) => (length * (d - start)) / span;
  const ticks: { pos: number; label: string; major: boolean }[] = [];
  const step =
    [1, 2, 5]
      .flatMap((k) => Array.from({ length: 8 }, (_, i) => k * 10 ** i))
      .sort((a, b) => a - b)
      .find((v) => (v * length) / span >= 9) ?? 10000000;
  const major = step * ((step * length) / span >= 80 ? 1 : 5);
  for (let y = Math.ceil(start / step) * step; y < end; y += step) {
    ticks.push({ pos: at(y), label: yearLabel(y), major: y % major === 0 || y === start });
    if (span <= 5)
      for (let month = 2; month <= 12; month++) {
        ticks.push({
          pos: at(dateToDecimalYear({ ...yearDate(y), month })),
          label: span === 1 ? itemAt(RUSSIAN_MONTHS_NOM, month - 1).slice(0, 3) : '',
          major: span === 1 || month % 3 === 1,
        });
      }
  }
  return { length, at, ticks };
}
// Pack real intervals independently from their captions. Short labels
// are indexed in the left column of the vertical poster.
export function verticalTracks(spans: Span[], minimum = 0) {
  const ends: number[] = [];
  const items = spans.map((span) => {
    const center = (span.from + span.until) / 2;
    let track = ends.findIndex((end) => end <= Math.min(span.from, center - minimum / 2));
    if (track < 0) track = ends.length;
    ends[track] = Math.max(span.until, center + minimum / 2);
    return { span, track };
  });
  return { items, count: ends.length };
}

export function spanTracks(spans: Span[], row: ScaleRow, axis: ReturnType<typeof ruler>) {
  const tracks: { end: number; kind: Span['kind'] }[] = [];
  return spans
    .filter((s) => s.until > row.start && s.from < row.end)
    .map((s) => {
      const left = axis.at(Math.max(s.from, row.start)),
        right = axis.at(Math.min(s.until, row.end));
      const width = right - left;
      const title = (s.from < row.start ? '← ' : '') + s.name + (s.until > row.end ? ' →' : '');
      const label = s.kind === 'period' && s.year.includes('–') ? s.year : s.date;
      // Reserve room for short spans' captions without widening the interval itself.
      const minWidth = Math.max(160, Math.min(520, Math.max(title.length * 7, label.length * 9) + 16));
      const room = Math.min(
        axis.length,
        Math.max(width, s.kind === 'period' ? minWidth : Math.max(286, minWidth)),
      );
      const center = Math.max(room / 2, Math.min(axis.length - room / 2, (left + right) / 2));
      let track = tracks.findIndex((l) => l.kind === s.kind && l.end <= center - room / 2 + 0.001);
      if (track < 0) track = tracks.length;
      tracks[track] = { kind: s.kind, end: center + room / 2 };
      return {
        ...s,
        left,
        right,
        title,
        label,
        room,
        center,
        track,
        inside: width >= room - 0.01 && s.kind === 'period',
      };
    });
}

export function horizontalSection(section: ScaleRow, w: number, left: number, edge: number) {
  const chartWidth = w - 2 * left;
  const run = chartWidth - 2 * edge;
  // Each row uses a linear scale. For a single instant show the whole year.
  const start = section.events[0]?.from ?? section.start,
    last = section.events.at(-1)?.from ?? section.end;
  const from = last === start ? section.start : start,
    until = last === start ? section.end : last;
  const position = (time: number) => edge + (run * (time - from)) / (until - from);
  const axis = ruler(section, chartWidth);
  const columns = eventColumns(section);
  const staged = columns.map((group, i) => ({
    ...group,
    lower: !!(i % 2),
    point: left + position(group.from),
  }));
  function side(lower: boolean) {
    const selected = staged.filter((c) => c.lower === lower);
    return selected.map((c, i) => ({ ...c, width: Math.min(
        500,
        (c.point - 29) * 2,
        (w - 29 - c.point) * 2,
        c.point - (selected[i - 1]?.point ?? -Infinity),
        (selected[i + 1]?.point ?? Infinity) - c.point,
      ) - 23,
    }));
  }
  const ticks = axis.ticks.flatMap((tick) => {
    const moment = section.start + (tick.pos / chartWidth) * (section.end - section.start);
    return moment < from || moment > until ? [] : [{ major: tick.major, pos: left + position(moment) }];
  });
  return { upper: side(false), lower: side(true), ticks, points: staged.map((c) => c.point) };
}
