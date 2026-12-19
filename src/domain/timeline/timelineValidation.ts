import { processLinkIssue } from './processes';
import { stored } from './schemas';
import type { TimelineData, Story, EditorTab } from '../../types/timeline';
type TimelineIssue = { message: string; tab?: EditorTab; story?: Story };

// Check relationships only after structural parsing and legacy year conversion.
export function timelineIssue(draftTimeline: TimelineData): TimelineIssue | null {
  if (
    !Number.isInteger(draftTimeline.startYear) ||
    !Number.isInteger(draftTimeline.endYear) ||
    draftTimeline.startYear < -999999 ||
    draftTimeline.endYear > 100001
  )
    return { message: 'Проверьте границы шкалы.', tab: 'details' };
  if (draftTimeline.endYear <= draftTimeline.startYear)
    return { message: 'Год окончания должен быть позже начала.', tab: 'details' };
  if (draftTimeline.stories.some((s) => s.timelineId !== draftTimeline.id))
    return { message: 'Событие принадлежит другой ленте.', tab: 'stories' };
  const issue = processLinkIssue(draftTimeline);
  if (issue) return { ...issue, tab: issue.story ? 'stories' : 'processes' };
  return null;
}

export function validateTimeline(draftTimeline: TimelineData): TimelineIssue | null {
  const result = stored.safeParse(draftTimeline);
  if (!result.success) {
    const error = result.error.issues[0];
    const [section, index] = error?.path ?? [];
    const story =
      section === 'stories' && typeof index === 'number' ? draftTimeline.stories[index] : undefined;
    const tab =
      section === 'stories' || section === 'periods' || section === 'categories' || section === 'processes'
        ? section
        : section === 'look'
          ? 'look'
          : 'details';
    const field = error?.path.join('.') || 'timeline';
    const detail = error?.code === 'too_big' ? ' Максимум — ' + String(error.maximum) + '.' : '';
    const target = story ? 'события «' + (story.title || 'Без названия') + '»' : 'ленты';
    return { message: 'Проверьте поле ' + field + ' ' + target + '.' + detail, tab, story };
  }
  return timelineIssue(draftTimeline);
}
