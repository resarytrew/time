import type { Story, TimelineDate } from '../../types/timeline';
import { astronomicalYear, dateToDecimalYear, daysInYear, shiftDate } from '../../domain/time/calendar';
import { processEnd } from '../../domain/timeline/processes';
import { formatTimelineDate } from '../../utils/dateUtils';

export const tasks = {
  order: 'Восстанови хронологию',
  mistake: 'Найди ошибку',
  earlier: 'Что было раньше?',
  dates: 'Пропущенные даты',
  events: 'Пропущенные события',
};
export type Task = keyof typeof tasks;
export type PaperTask = 'dates' | 'events';
export type BoardTask = Exclude<Task, PaperTask>;
export function isPaper(task: Task): task is PaperTask {
  return task === 'dates' || task === 'events';
}
export const minimum = { order: 3, mistake: 4, earlier: 2, dates: 1, events: 1 };
export const maximum = (task: Task) => (task === 'order' || task === 'mistake' ? 8 : Infinity);
export const dateLabel = (s: Story) =>
  formatTimelineDate({ ...s.startDate, formatOverride: 'auto' }, 'dd.MM.yyyy');

export function shuffle<T>(input: readonly T[], random = Math.random) {
  const values = [...input];
  for (let i = values.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    const a = values[i], b = values[j];
    if (a === undefined || b === undefined) continue;
    values[i] = b;
    values[j] = a;
  }
  return values;
}

// Compare starts only. A partial date denotes the entire stated year or month.
const start = (s: Story) => dateToDecimalYear(s.startDate);
const end = (s: Story) => processEnd(s.startDate);
export function chronological(stories: Story[]) {
  return [...stories].sort((a, b) => start(a) - start(b));
}
export function ambiguous(stories: Story[]) {
  const sorted = chronological(stories);
  return sorted.some((s, i) => {
    const previous = sorted[i - 1];
    return previous !== undefined && start(s) < end(previous) - 1e-9;
  });
}

// Earliest finishing interval first gives the maximum number of distinct starts.
export function distinctPool(stories: Story[]) {
  const pool: Story[] = [];
  for (const story of [...stories].sort((a, b) => end(a) - end(b))) {
    const previous = pool.at(-1);
    if (!previous || start(story) >= end(previous) - 1e-9) pool.push(story);
  }
  return pool;
}
export function sample(stories: Story[], count: number, task: Task, previous: Story[] = []) {
  const random = shuffle(stories);
  const old = new Set(previous.map((s) => s.id));
  const result: Story[] = [];
  if (!count) return result;
  // Try a fresh event first. Fall back to interval scheduling for dense timelines.
  random.sort((a, b) => Number(old.has(a.id)) - Number(old.has(b.id)));
  if (isPaper(task)) return chronological(random.slice(0, count));
  for (const story of random) {
    if (!result.some((s) => start(story) < end(s) - 1e-9 && start(s) < end(story) - 1e-9)) result.push(story);
    if (result.length === count) return chronological(result);
  }
  return chronological(shuffle(distinctPool(random)).slice(0, count));
}

export function relocate<T>(items: T[], from: number, to: number) {
  const copy = [...items];
  if (from < 0 || from >= items.length) return copy;
  copy.splice(to, 0, ...copy.splice(from, 1));
  return copy;
}

export type Slot = Story | null;
export function initialSlots(task: BoardTask, sorted: Story[], random = Math.random): Slot[] {
  if (task === 'mistake') {
    const from = Math.floor(random() * sorted.length);
    const targets = sorted.map((_, i) => i).filter((i) => Math.abs(i - from) >= 2);
    const to = targets[Math.floor(random() * targets.length)];
    return to === undefined ? [...sorted] : relocate(sorted, from, to);
  }
  if (task === 'earlier') return shuffle(sorted, random);
  const cards = shuffle(sorted, random);
  if (cards.every((card, i) => card === sorted[i])) cards.push(...cards.splice(0, 1));
  return [...Array(sorted.length).fill(null), ...cards];
}
export function place(slots: Slot[], from: number, to: number, task: BoardTask) {
  if (from === to || !slots[from] || to < 0 || to >= slots.length) return slots;
  if (task === 'mistake') return relocate(slots, from, to);
  const copy = [...slots];
  copy[from] = slots[to] ?? null;
  copy[to] = slots[from];
  return copy;
}

const plural = new Intl.PluralRules('ru');
function units(n: number, one: string, few: string, many: string) {
  const form = plural.select(n);
  return n + ' ' + (form === 'one' ? one : form === 'few' ? few : many);
}
function minuteNumber(d: TimelineDate) {
  const y = astronomicalYear(d);
  const prev = y - 1;
  const days = 365 * prev + Math.floor(prev / 4) - Math.floor(prev / 100) + Math.floor(prev / 400);
  return days * 1440 + Math.round((dateToDecimalYear(d) - y) * daysInYear(y) * 1440);
}
export function difference(a: TimelineDate, b: TimelineDate) {
  const years = astronomicalYear(b) - astronomicalYear(a);
  if (!a.month || !b.month) return units(years, 'год', 'года', 'лет');
  const totalMonths = years * 12 + b.month - a.month;
  const calendar = (count: number) =>
    [
      count >= 12 && units(Math.floor(count / 12), 'год', 'года', 'лет'),
      count % 12 && units(count % 12, 'месяц', 'месяца', 'месяцев'),
    ]
      .filter(Boolean)
      .join(' ');
  if (!a.day || !b.day) return calendar(totalMonths);
  const hours = a.hour != null && b.hour != null;
  const minutes = hours && a.minute != null && b.minute != null;
  const value = (d: TimelineDate) =>
    minuteNumber({ ...d, hour: hours ? d.hour : 0, minute: minutes ? d.minute : 0 });
  // Count whole calendar months, clamping leap days and short month ends.
  const anniversary = (count: number) => value(shiftDate(a, count / 12, 12));
  const elapsed = anniversary(totalMonths) > value(b) ? totalMonths - 1 : totalMonths;
  const delta = value(b) - anniversary(elapsed);
  const days = Math.floor(delta / 1440);
  const h = Math.floor((delta % 1440) / 60);
  const m = delta % 60;
  return [calendar(elapsed), days && units(days, 'день', 'дня', 'дней'), h && h + ' ч', m && m + ' мин']
    .filter(Boolean)
    .join(' ');
}
