import { timelineIssue } from '../../domain/timeline/timelineValidation';
import { z } from 'zod';
import { dateToDecimalYear, fromHistoricalYear } from '../../domain/time/calendar';
import type { TimelineData } from '../../types/timeline';
import { withAppAssetUrls } from '../../utils/assetPaths';

import { id, invitationCode, stored } from '../../domain/timeline/schemas';

export const memberSchema = z.object({
  uid: id,
  role: z.literal('editor'),
  displayName: z.string().min(1).max(100),
  joinedWithCode: invitationCode,
  joinedAt: z.unknown().optional(),
});
export function decodeTimeline(input: unknown): TimelineData {
  const parsed = stored.safeParse(input);
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path.join('.') || 'timeline';
    throw new Error('Проверьте данные проекта в поле «' + field + '».');
  }
  const data = parsed.data;
  const convert = data.timeSystem ? (n: number) => n : fromHistoricalYear;
  const startYear = convert(data.startYear),
    endYear = convert(data.endYear);
  const timeline: TimelineData = {
    ...data,
    timeSystem: 'astronomical-v1',
    startYear,
    endYear,
    stories: data.stories.map((s) => ({ ...s, sortKey: dateToDecimalYear(s.startDate) })),
  };
  const issue = timelineIssue(timeline);
  if (issue) throw new Error(issue.message);
  return withAppAssetUrls(timeline);
}
