import { itemAt } from './array';
import type { TimelineData, TimelineDate } from '../types/timeline';
import { dateToDecimalYear, yearDate, yearLabel } from '../domain/time/calendar';
import { processEnd } from '../domain/timeline/processes';
import { formatTimelineDate, RUSSIAN_MONTHS_NOM } from './dateUtils';
import type { EditorialEdits, EditorialLayout } from './editorialLayout';

const categoryColors = ['#008681', '#bf4a20', '#62772d', '#e79c15', '#6268a0', '#175984', '#953e64', '#76512f'];
const periodColors = ['#ffd375', '#306e9e', '#bd5829', '#168780', '#125461', '#726799', '#93455d'];
const gap = 0.115;
const sweep = 2 * (Math.PI - gap);
export const orbitDate = (d: TimelineDate) => formatTimelineDate({ ...d, formatOverride: 'auto' }, 'dd.MM.yyyy');
const range = (a: TimelineDate, b: TimelineDate) =>
  orbitDate(a) === orbitDate(b) ? orbitDate(a) : orbitDate(a) + '–' + orbitDate(b);

type Arc = {
  key: string;
  name: string;
  from: number;
  until: number;
  color: string;
  date: string;
  period: boolean;
};

// Adjacent periods can change at the same historical date. Concurrent
// processes keep independent inclusive ends even if their years coincide.
function lanes(items: Arc[]) {
  const ends: number[] = [];
  const arcs = items.map((item) => {
    let track = ends.findIndex((end) => end <= item.from);
    if (track < 0) track = ends.length;
    ends[track] = item.until;
    return { ...item, track };
  });
  return { arcs, count: ends.length };
}

export function orbitLayout(t: TimelineData, m: EditorialLayout, edits: EditorialEdits = {}) {
  const color = (key: string, fallback: string) => {
    const ink = edits.inks?.[key];
    return ink && /^#[a-f\d]{6}$/i.test(ink) ? ink : fallback;
  };
  const categories = [...t.categories, { id: '', title: 'Без категории' }].map((c, i) => {
    const key = 'category:' + c.id;
    return {
      ...c,
      key,
      title: edits.entries?.[key]?.title?.trim() || c.title,
      color: color(key, c.id ? itemAt(categoryColors, i % categoryColors.length) : '#526568'),
    };
  });
  const byId = new Map(categories.map((c) => [c.id, c]));
  const parents = new Map(t.processes.map((p) => [p.id, p.categoryId]));
  const used = new Set<string>();
  const events = [],
    processes: Arc[] = [];
  for (const item of m.items) {
    const source = item.source;
    const parent = 'processId' in source && source.processId ? parents.get(source.processId) : undefined;
    const cat = byId.get(parent ?? source.categoryId) ?? categories.at(-1)!;
    used.add(cat.key);
    const from = dateToDecimalYear(source.startDate);
    const data = { key: item.key, name: item.name, from, color: cat.color };
    if (item.process && item.end) {
      processes.push({
        ...data,
        period: false,
        until: processEnd(item.end),
        date: range(source.startDate, item.end),
      });
    } else {
      events.push({
        ...data,
        date: item.end ? range(source.startDate, item.end) : orbitDate(source.startDate),
        yearOnly: !source.startDate.month && !item.end,
        last: dateToDecimalYear(item.end ?? source.startDate),
      });
    }
  }
  const periods = t.periods
    .slice()
    .sort((a, b) => dateToDecimalYear(a.startDate) - dateToDecimalYear(b.startDate))
    .map((p, i) => {
      const key = 'period:' + p.id,
        entry = edits.entries?.[key];
      const startDate = entry?.dates?.start ?? p.startDate,
        endDate = entry?.dates?.end ?? p.endDate;
      return {
        key,
        startText: orbitDate(startDate),
        endText: orbitDate(endDate),
        title: entry?.title ?? p.title,
        name: entry?.title?.trim() || p.title,
        period: true,
        hidden: !!entry?.hidden,
        date: range(startDate, endDate),
        from: dateToDecimalYear(startDate),
        end: dateToDecimalYear(endDate),
        until: processEnd(endDate),
        color: color(key, itemAt(periodColors, i % periodColors.length)),
      };
    });
  const shown = periods.filter((p) => !p.hidden).sort((a, b) => a.from - b.from);
  const outer = lanes(
    shown.map((p, i) => ({ ...p, until: p.from < p.end && p.end === shown[i + 1]?.from ? p.end : p.until })),
  );
  const inner = lanes(processes);
  const arcs = [...outer.arcs, ...inner.arcs];
  const empty = !events.length && !arcs.length;
  const start = empty ? 0 : Math.floor(Math.min(...events.map((e) => e.from), ...arcs.map((a) => a.from)));
  const last = empty ? 0 : Math.max(...events.map((e) => e.last), ...arcs.map((a) => a.until - 1e-9));
  const year = Math.floor(last);
  const end = Math.max(start + 1, ...events.map((e) => e.last), ...arcs.map((a) => a.until));
  const angle = (moment: number) => gap + (sweep * (moment - start)) / (end - start);
  const ticks: { angle: number; label: string; time: number; major: boolean }[] = [];
  if (year === start) {
    for (let i = 1; i <= 12; i++) {
      const time = dateToDecimalYear({ ...yearDate(start), month: i });
      ticks.push({ angle: angle(time), label: itemAt(RUSSIAN_MONTHS_NOM, i - 1).slice(0, 3), time, major: true });
    }
  } else {
    const span = end - start;
    const steps = [1, 2, 5].flatMap((k) => Array.from({ length: 8 }, (_, i) => k * 10 ** i)).sort((a, b) => a - b);
    const step = steps.find((s) => span / s <= (start <= 0 ? 35 : year > 9999 ? 49 : 78)) ?? 10000000;
    const minor = step % 5 === 0 ? step / 5 : step % 2 === 0 ? step / 2 : 1;
    const times = new Set([start, year]);
    for (let y = Math.ceil(start / minor) * minor; y <= year; y += minor) times.add(y);
    for (const time of [...times].sort((a, b) => a - b)) {
      const major =
        time === start ||
        time === year ||
        (time % step === 0 && time - start >= step * 0.7 && year - time >= step * 0.7);
      ticks.push({ time, angle: angle(time), label: major ? yearLabel(time) : '', major });
    }
  }
  const labelled = new Set(ticks.filter((t) => year !== start && t.label).map((t) => t.time));
  return {
    outer,
    inner,
    periods,
    empty,
    angle,
    ticks,
    start,
    end,
    range: yearLabel(start) + (year === start ? '' : '–' + yearLabel(year)),
    categories: categories.filter((c) => used.has(c.key)),
    events: events.map((e) => ({
      ...e,
      angle: angle(e.from),
      showDate: edits.showDates || !e.yearOnly || !labelled.has(e.from),
    })),
  };
}
