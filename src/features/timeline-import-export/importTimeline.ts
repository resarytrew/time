import { createBlankTimeline } from '../../data/demoTimeline';
import type { TimelineData } from '../../types/timeline';
import { dateToDecimalYear, fromHistoricalYear } from '../../domain/time/calendar';
import { importSchema } from '../../infrastructure/validation/timelineSchema';
import { normalizeStoryGroup } from '../../utils/storyGroups';
import { includeProcessBounds, processLinkIssue } from '../../domain/timeline/processes';
import { includeStoryBounds } from '../../domain/timeline/timelineOperations';

export function sanitizeImportedTimeline(
  input: unknown,
  current: TimelineData,
  currentUserId: string,
): TimelineData | null {
  const candidate = input && typeof input === 'object' && 'timeline' in input ? input.timeline : input;
  const result = importSchema.safeParse(candidate);
  if (!result.success) return null;
  const raw = result.data;
  const bound = (value: number | undefined, fallback: number) =>
    value === undefined ? fallback : raw.timeSystem ? value : fromHistoricalYear(value);
  const startYear = bound(raw.startYear, current.startYear),
    endYear = bound(raw.endYear, current.endYear);
  if (endYear <= startYear) return null;
  const base = createBlankTimeline(current.ownerId, current.ownerName, raw.title);
  const categories = raw.categories ?? base.categories;
  const ids = new Set(categories.map((c) => c.id));
  const stories = raw.stories.map((s) => ({
    ...s,
    timelineId: current.id,
    authorId: currentUserId,
    sortKey: dateToDecimalYear(s.startDate),
    categoryId: ids.has(s.categoryId) ? s.categoryId : '',
    groupName: ids.has(s.categoryId) ? normalizeStoryGroup(s.groupName) : '',
  }));
  const timeline = includeStoryBounds(
    {
      ...base,
      ...raw,
      id: current.id,
      isDemo: false,
      timeSystem: 'astronomical-v1',
      startYear,
      endYear,
      privacy: raw.privacy ?? current.privacy,
      opensAt: raw.opensAt ?? current.opensAt,
      look: { ...current.look, ...raw.look },
      settings: { ...current.settings, ...raw.settings },
      categories,
      processes: raw.processes ?? [],
      stories,
    },
    stories,
  );
  return processLinkIssue(timeline) ? null : includeProcessBounds(timeline);
}
