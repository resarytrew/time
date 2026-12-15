import type { TimelineData, Story, Category, TimelineDate } from '../../types/timeline';
import { dateToDecimalYear, validDate } from '../time/calendar';
import { replaceStoryText, type StoryTextField } from '../../utils/storyText';
import { applyStoryTags } from '../../utils/storyTags';
import { groupCategoryStories } from '../../utils/storyGroups';

export function includeStoryBounds(t: TimelineData, stories: Story[]): TimelineData {
  let { startYear, endYear } = t;
  for (const s of stories) {
    if (validDate(s.startDate)) {
      startYear = Math.min(startYear, Math.floor(s.sortKey));
      endYear = Math.max(endYear, Math.ceil(s.sortKey));
    }
    if (s.endDate && validDate(s.endDate)) endYear = Math.max(endYear, Math.ceil(dateToDecimalYear(s.endDate)));
  }
  return { ...t, startYear, endYear };
}

function normalize(t: TimelineData, s: Story, previous?: Story): Story {
  // Linking through either form should use the same lane as dropping onto a process.
  const parent = s.processId && s.processId !== previous?.processId
    ? t.processes.find((p) => p.id === s.processId)
    : undefined;
  const categoryId = parent?.categoryId ?? (t.categories.some((c) => c.id === s.categoryId) ? s.categoryId : '');
  return {
    ...s,
    categoryId,
    ...((!categoryId || categoryId !== s.categoryId) && s.groupName ? { groupName: '' } : {}),
    timelineId: t.id,
    sortKey: dateToDecimalYear(s.startDate),
  };
}
export function addTimelineStories(t: TimelineData, batch: Story[]) {
  const ids = new Set(t.stories.map((s) => s.id));
  const additions = batch
    .filter((s) => {
      if (!s.id || ids.has(s.id)) return false;
      ids.add(s.id);
      return true;
    })
    .map((s) => normalize(t, s));
  return additions.length ? includeStoryBounds({ ...t, stories: [...t.stories, ...additions] }, additions) : t;
}
export function updateTimelineStory(t: TimelineData, updated: Story): TimelineData {
  const existing = t.stories.find((s) => s.id === updated.id);
  if (!existing) return t;
  const next = normalize(t, { ...updated, authorId: existing.authorId }, existing);
  if (next.categoryId !== existing.categoryId) next.groupName = '';
  return includeStoryBounds({ ...t, stories: t.stories.map((s) => (s.id === next.id ? next : s)) }, [next]);
}
export function changeCategories(prev: TimelineData, categories: Category[]) {
  const ids = new Set(categories.map((c) => c.id));
  return {
    ...prev,
    categories,
    processes: prev.processes.map(p => p.categoryId && !ids.has(p.categoryId) ? { ...p, categoryId: '' } : p),
    stories: prev.stories.map((s) =>
      s.categoryId && !ids.has(s.categoryId) ? { ...s, categoryId: '', groupName: '' } : s,
    ),
  };
}
export function replaceTimelineText(
  prev: TimelineData,
  ids: string[],
  field: StoryTextField,
  find: string,
  replacement: string,
): TimelineData {
  if (!ids.length || !find.trim()) return prev;
  const selected = new Set(ids);
  return {
    ...prev,
    stories: prev.stories.map((story) =>
      selected.has(story.id) ? replaceStoryText(story, field, find, replacement) : story,
    ),
  };
}
export function bulkTags(prev: TimelineData, ids: string[], tags: string[], remove: boolean): TimelineData {
  if (!ids.length || !tags.length) return prev;
  const selected = new Set(ids);

  let changed = false;
  const stories = prev.stories.map((story) => {
    if (!selected.has(story.id)) return story;
    const next = applyStoryTags(story.tags, tags, remove);
    if (next.length === story.tags.length && next.every((tag, i) => tag === story.tags[i])) return story;
    changed = true;
    return { ...story, tags: next };
  });
  return changed ? { ...prev, stories } : prev;
}
export function bulkStories(prev: TimelineData, ids: string[], categoryId: string | null): TimelineData {
  if (!ids.length || (categoryId && !prev.categories.some((category) => category.id === categoryId))) return prev;
  const selected = new Set(ids);
  return {
    ...prev,
    stories:
      categoryId === null
        ? prev.stories.filter((story) => !selected.has(story.id))
        : prev.stories.map((story) =>
            selected.has(story.id) && story.categoryId !== categoryId
              ? { ...story, categoryId, ...(story.groupName ? { groupName: '' } : {}) }
              : story,
          ),
  };
}
export function groupStories(
  prev: TimelineData,
  categoryId: string,
  ids: string[],
  name: string,
  removed: string[] = [],
): TimelineData {
  if (!prev.categories.some((category) => category.id === categoryId)) return prev;
  return {
    ...prev,
    stories: groupCategoryStories(
      groupCategoryStories(prev.stories, categoryId, new Set(removed), ''),
      categoryId,
      new Set(ids),
      name,
    ),
  };
}

// Metadata edits cannot replace the project identity, collections or authors.
type MetadataPatch = Partial<
  Omit<
    TimelineData,
    | 'id'
    | 'ownerId'
    | 'ownerName'
    | 'timeSystem'
    | 'isDemo'
    | 'stories'
    | 'categories'
    | 'processes'
    | 'periods'
    | 'look'
    | 'settings'
  >
> & { look?: Partial<TimelineData['look']>; settings?: Partial<TimelineData['settings']> };
export function updateMetadata(t: TimelineData, patch: MetadataPatch): TimelineData {
  return {
    ...t,
    title: patch.title ?? t.title,
    about: patch.about ?? t.about,
    intro: patch.intro ?? t.intro,
    introImage: patch.introImage ?? t.introImage,
    opensAt: patch.opensAt ?? t.opensAt,
    privacy: patch.privacy ?? t.privacy,
    groupEditEnabled: patch.groupEditEnabled ?? t.groupEditEnabled,
    startYear: patch.startYear ?? t.startYear,
    endYear: patch.endYear ?? t.endYear,
    look: patch.look ? { ...t.look, ...patch.look } : t.look,
    settings: patch.settings ? { ...t.settings, ...patch.settings } : t.settings,
  };
}

export function createStory(
  t: TimelineData,
  id: string,
  authorId: string,
  title: string,
  startDate: TimelineDate,
  categoryId: string,
  processId?: string,
): Story {
  return normalize(t, {
    id,
    timelineId: t.id,
    authorId,
    title: title.trim(),
    ...(processId ? { processId } : {}),
    startDate: { ...startDate },
    endDate: null,
    sortKey: dateToDecimalYear(startDate),
    categoryId,
    tags: [],
    link: '',
    intro: '',
    body: '',
    media: [],
  });
}
