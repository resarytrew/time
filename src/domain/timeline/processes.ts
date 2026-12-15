import type { HistoricalProcess, Story, TimelineData, TimelineDate } from '../../types/timeline';
import { bulkStories } from './timelineOperations';
import { astronomicalYear, dateToDecimalYear, daysInYear, validDate, yearDate } from '../time/calendar';

// Smaller than one minute even at the largest supported year. Absorbs
// rounding when the exclusive end is the first minute of the next year.
const epsilon = 1e-9;

// A year-only end includes December, a month-only end includes its last day.
export function processEnd(date: TimelineDate) {
  const year = astronomicalYear(date);
  if (!date.month) return year + 1;
  if (!date.day) return date.month === 12 ? year + 1 : dateToDecimalYear({ ...yearDate(year), month: date.month + 1 });
  const minutes = date.hour == null ? 1440 : date.minute == null ? 60 : 1;
  return dateToDecimalYear(date) + minutes / (1440 * daysInYear(year));
}

export function containsStory(p: HistoricalProcess, story: Pick<Story, 'startDate' | 'endDate'>) {
  return (
    dateToDecimalYear(story.startDate) >= dateToDecimalYear(p.startDate) &&
    dateToDecimalYear(story.endDate ?? story.startDate) < processEnd(p.endDate) - epsilon
  );
}

export function processIssue(p: HistoricalProcess, stories: Story[]) {
  if (!p.title.trim() || p.title.length > 160) return 'Укажите название процесса (до 160 символов).';
  if (
    !validDate(p.startDate) ||
    !validDate(p.endDate) ||
    dateToDecimalYear(p.startDate) >= processEnd(p.endDate) - epsilon
  )
    return 'Проверьте даты процесса. Окончание не может быть раньше начала.';
  const outside = stories.find((s) => s.processId === p.id && !containsStory(p, s));
  return outside ? 'За пределами процесса окажется событие «' + outside.title + '».' : null;
}

export function processLinkIssue(t: TimelineData) {
  const processes = new Map(t.processes.map((p) => [p.id, p]));
  if (processes.size !== t.processes.length) return { message: 'Идентификаторы процессов должны быть уникальными.' };
  for (const p of t.processes) {
    const message = processIssue(p, []);
    if (message) return { message };
    if (
      !/^[A-Za-z0-9_-]{1,128}$/.test(p.id) ||
      p.description.length > 4000 ||
      (p.categoryId && !t.categories.some((c) => c.id === p.categoryId))
    )
      return { message: 'Проверьте данные процесса «' + p.title + '».' };
  }
  for (const story of t.stories) {
    if (story.processId === undefined) continue;
    const process = processes.get(story.processId);
    if (!process || !containsStory(process, story))
      return { story, message: 'Проверьте процесс и даты события «' + story.title + '».' };
  }
  return null;
}

export function includeProcessBounds(t: TimelineData): TimelineData {
  let { startYear, endYear } = t;
  for (const p of t.processes) {
    startYear = Math.min(startYear, astronomicalYear(p.startDate));
    endYear = Math.max(endYear, Math.ceil(processEnd(p.endDate) - epsilon));
  }
  return { ...t, startYear, endYear };
}

export function upsertProcess(t: TimelineData, process: HistoricalProcess, expandBounds = true): TimelineData {
  const previous = t.processes.find((p) => p.id === process.id);
  const moved = previous && previous.categoryId !== process.categoryId;
  if (moved && process.categoryId && !t.categories.some((c) => c.id === process.categoryId)) return t;
  const processes = previous
    ? t.processes.map((p) => (p.id === process.id ? process : p))
    : [...t.processes, process];
  // Form edits and drag-and-drop move the whole process in a single undo step.
  const members = moved ? t.stories.filter((s) => s.processId === process.id).map((s) => s.id) : [];
  const next = { ...bulkStories(t, members, process.categoryId), processes };
  return expandBounds ? includeProcessBounds(next) : next;
}

// A lane change is one history entry. Work from the draft, never the filtered viewport.
export function moveProcess(t: TimelineData, id: string, categoryId: string): TimelineData {
  const process = t.processes.find((p) => p.id === id);
  if (!process || process.categoryId === categoryId) return t;
  return upsertProcess(t, { ...process, categoryId }, false);
}

export function removeProcess(t: TimelineData, id: string): TimelineData {
  return {
    ...t,
    processes: t.processes.filter((p) => p.id !== id),
    stories: t.stories.map((s) => {
      if (s.processId !== id) return s;
      const copy = { ...s };
      delete copy.processId;
      return copy;
    }),
  };
}
