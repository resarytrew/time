import { processLinkIssue } from './processes';
import { dateToDecimalYear, validDate } from '../time/calendar';
import type { TimelineData, Story, EditorTab } from '../../types/timeline';
export function validateTimeline(
  draftTimeline: TimelineData,
): { message: string; tab?: EditorTab; story?: Story } | null {
  if (
    !Number.isInteger(draftTimeline.startYear) ||
    !Number.isInteger(draftTimeline.endYear) ||
    draftTimeline.startYear < -999999 ||
    draftTimeline.endYear > 100001
  )
    return { message: 'Проверьте границы шкалы.', tab: 'details' };
  if (draftTimeline.categories.length > 20 || draftTimeline.periods.length > 30)
    return { message: 'Допустимо не более 20 категорий и 30 периодов.' };
  if (draftTimeline.stories.some((s) => s.media.length > 12 || s.tags.length > 15))
    return { message: 'Допустимо не более 12 медиафайлов и 15 тегов у события.' };
  if (!draftTimeline.title.trim() || draftTimeline.endYear <= draftTimeline.startYear) {
    return { message: 'Укажите название ленты и год окончания позже начала.' };
  }
  const invalid = draftTimeline.stories.find(
    (s) =>
      !s.title.trim() ||
      !validDate(s.startDate) ||
      (s.endDate && (!validDate(s.endDate) || dateToDecimalYear(s.endDate) < s.sortKey)),
  );
  if (invalid) {
    return {
      message: 'Проверьте название и порядок дат события «' + (invalid.title || 'Без названия') + '».',
      tab: 'stories',
      story: invalid,
    };
  }
  if (
    draftTimeline.periods.some(
      (p) =>
        !validDate(p.startDate) ||
        !validDate(p.endDate) ||
        dateToDecimalYear(p.endDate) < dateToDecimalYear(p.startDate),
    )
  ) {
    return { message: 'Проверьте даты периодов. Конец должен быть после начала.', tab: 'periods' };
  }
  const issue = processLinkIssue(draftTimeline);
  if (issue) return { ...issue, tab: issue.story ? 'stories' : 'processes' };
  return null;
}
