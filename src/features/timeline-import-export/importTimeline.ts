import { normalizeStoryGroup } from '../../utils/storyGroups';
import { createBlankTimeline } from '../../data/demoTimeline';
import type { Category, Period, Story, TimelineData, TimelineLook, TimelineSettings } from '../../types/timeline';
import { dateToDecimalYear, validDate } from '../../utils/dateUtils';

function clampStr(v: unknown, max: number): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

export function sanitizeImportedTimeline(
  imported: unknown,
  current: TimelineData,
  currentUserId: string,
): TimelineData | null {
  if (!imported || typeof imported !== 'object') return null;
  const container = imported as Record<string, unknown>;
  const candidate =
    container.timeline && typeof container.timeline === 'object'
      ? (container.timeline as Partial<TimelineData>)
      : (container as Partial<TimelineData>);
  const raw = candidate as Partial<TimelineData> & { stories?: unknown[]; categories?: unknown[]; periods?: unknown[] };
  if (typeof raw.title !== 'string' || !Array.isArray(raw.stories)) return null;

  const base = createBlankTimeline(current.ownerId, current.ownerName || 'Автор', raw.title || current.title);
  const categoriesRaw = Array.isArray(raw.categories) ? raw.categories : base.categories;
  const periodsRaw = Array.isArray(raw.periods) ? raw.periods : base.periods;

  if (raw.stories.length > 500 || categoriesRaw.length > 20 || periodsRaw.length > 30) return null;
  if (
    [...raw.stories, ...periodsRaw].some(
      (item) => !item?.startDate || !validDate(item.startDate) || (item.endDate && !validDate(item.endDate)),
    )
  )
    return null;
  if (
    raw.look &&
    ((raw.look.zoom != null && !isFiniteNumber(raw.look.zoom)) ||
      (raw.look.panel3dDepth != null && !isFiniteNumber(raw.look.panel3dDepth)))
  )
    return null;

  const categories: Category[] = categoriesRaw
    .filter((c): c is Category => Boolean(c && typeof c === 'object'))
    .slice(0, 20)
    .map((c, idx) => ({
      id: clampStr((c as Category).id, 128) || `cat_${idx + 1}`,
      title: clampStr((c as Category).title, 120) || `Категория ${idx + 1}`,
      color: clampStr((c as Category).color, 32) || '#a478db',
      description: clampStr((c as Category).description, 400),
    }));

  const safeCategoryIds = new Set(categories.map((c) => c.id));

  const periods: Period[] = periodsRaw
    .filter((p): p is Period => Boolean(p && typeof p === 'object'))
    .slice(0, 30)
    .map((p, idx) => {
      const pp = p as Period;
      const startDate =
        pp.startDate && typeof pp.startDate === 'object'
          ? pp.startDate
          : { year: current.startYear, month: 1, day: 1, era: 'AD' as const };
      const endDate = pp.endDate && typeof pp.endDate === 'object' ? pp.endDate : startDate;
      return {
        id: clampStr(pp.id, 128) || `per_${idx + 1}`,
        title: clampStr(pp.title, 160) || `Период ${idx + 1}`,
        startDate,
        endDate,
        color: clampStr(pp.color, 32) || '#a478db',
        description: clampStr(pp.description, 500),
      };
    });

  const stories: Story[] = (raw.stories as unknown[])
    .filter((s): s is Story => Boolean(s && typeof s === 'object'))
    .slice(0, 500)
    .map((s, idx) => {
      const ss = s as Story;
      const startDate =
        ss.startDate && typeof ss.startDate === 'object'
          ? ss.startDate
          : { year: new Date().getFullYear(), month: 1, day: 1, era: 'AD' as const };
      const endDate = ss.endDate && typeof ss.endDate === 'object' ? ss.endDate : null;
      const sortKey = dateToDecimalYear(startDate);
      const media = Array.isArray(ss.media)
        ? ss.media.slice(0, 12).map((m: any, mIdx: number) => ({
            id: clampStr(m?.id, 128) || `m_${idx + 1}_${mIdx + 1}`,
            type: (m?.type === 'video' || m?.type === 'audio' ? m.type : 'image') as Story['media'][number]['type'],
            url: clampStr(m?.url, 1000),
            caption: clampStr(m?.caption, 300),
            credit: clampStr(m?.credit, 160),
            index: isFiniteNumber(m?.index) ? m.index : mIdx + 1,
          }))
        : [];
      return {
        id: clampStr(ss.id, 128) || `st_${idx + 1}_${Date.now().toString(36)}`,
        timelineId: current.id,
        authorId: currentUserId || current.ownerId || 'guest',
        title: clampStr(ss.title, 200) || 'Без названия',
        intro: clampStr(ss.intro, 1200),
        body: clampStr(ss.body, 12000),
        startDate,
        endDate,
        sortKey,
        categoryId: safeCategoryIds.has(ss.categoryId) ? ss.categoryId : '',
        ...(safeCategoryIds.has(ss.categoryId) && normalizeStoryGroup(ss.groupName)
          ? { groupName: normalizeStoryGroup(ss.groupName) }
          : {}),
        tags: Array.isArray(ss.tags)
          ? ss.tags
              .slice(0, 15)
              .map((t) => clampStr(t, 40))
              .filter(Boolean)
          : [],
        link: clampStr(ss.link, 1000),
        media,
      };
    });

  const lookRaw = raw.look && typeof raw.look === 'object' ? (raw.look as Partial<TimelineLook>) : {};
  const settingsRaw =
    raw.settings && typeof raw.settings === 'object' ? (raw.settings as Partial<TimelineSettings>) : {};

  const merged: TimelineData = {
    ...base,
    ...raw,
    id: current.id,
    ownerId: current.ownerId,
    ownerName: current.ownerName,
    isDemo: false,
    title: clampStr(raw.title, 160) || current.title,
    intro: clampStr(raw.intro, 1000),
    about: clampStr(raw.about, 5000),
    introImage: clampStr(raw.introImage, 1000),
    opensAt:
      raw.opensAt === 'last' || raw.opensAt === 'start' || raw.opensAt === 'today' || raw.opensAt === 'first'
        ? raw.opensAt
        : current.opensAt,
    startYear: isFiniteNumber(raw.startYear) ? raw.startYear : current.startYear,
    endYear: isFiniteNumber(raw.endYear) ? raw.endYear : current.endYear,
    privacy:
      raw.privacy === 'public' || raw.privacy === 'unlisted' || raw.privacy === 'private'
        ? raw.privacy
        : current.privacy,
    groupEditEnabled: Boolean(raw.groupEditEnabled),
    look: { ...base.look, ...current.look, ...lookRaw },
    settings: { ...base.settings, ...current.settings, ...settingsRaw },
    categories,
    periods,
    stories,
  };

  // Ensure stories remain within the declared range for a sensible default view.
  if (merged.stories.length > 0) {
    const years = merged.stories.map((s) => s.sortKey);
    const minY = Math.floor(Math.min(...years));
    const maxY = Math.ceil(Math.max(...years));
    if (merged.startYear > minY) merged.startYear = minY - 1;
    if (merged.endYear < maxY) merged.endYear = maxY + 1;
  }
  if (merged.endYear <= merged.startYear) {
    merged.endYear = merged.startYear + 1;
  }

  return merged;
}
