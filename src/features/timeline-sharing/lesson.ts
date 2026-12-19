import type { Story, TimelineData } from '../../types/timeline';
import { astronomicalYear } from '../../domain/time/calendar';
import { equal } from '../../application/timeline/merge';
import { changes } from '../../application/timeline/versions';

import type { Group, Lesson } from '../../domain/timeline/lesson';
export { emptyLesson, type Lesson, type Group } from '../../domain/timeline/lesson';
export function inGroup(story: Story, group: Group) {
  return (
    (!group.category || group.category === story.categoryId) &&
    astronomicalYear(story.startDate) >= group.from &&
    astronomicalYear(story.endDate ?? story.startDate) <= group.to
  );
}
export function allowedStory(lesson: Lesson, uid: string, story: Story) {
  if (!lesson.active) return true;
  if (lesson.locked) return false;
  if (!Object.keys(lesson.groups).length) return true;
  const assignment = lesson.assignments[uid];
  const group = assignment && lesson.groups[assignment];
  return !!group && inGroup(story, group);
}
export function assignmentIssue(lesson: Lesson, uid: string, before: TimelineData, next: TimelineData) {
  if (!lesson.active) return '';
  if (lesson.locked) return 'Учитель приостановил редактирование';
  if (
    Object.keys(lesson.groups).length &&
    (!equal(before.categories, next.categories) ||
      !equal(before.processes, next.processes) ||
      !equal(before.periods, next.periods))
  )
    return 'В группах можно менять только события своего задания';
  for (const row of changes(before.stories, next.stories)) {
    if (
      (row.before && !allowedStory(lesson, uid, row.before)) ||
      (row.after && !allowedStory(lesson, uid, row.after))
    )
      return 'Событие за пределами задания группы';
    if (!row.before && lesson.review) return 'Новое событие нужно отправить на проверку';
  }
  return '';
}
