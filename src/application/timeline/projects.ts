import { validateTimeline } from '../../domain/timeline/timelineValidation';
import type { TimelineData } from '../../types/timeline';
import { createBlankTimeline } from '../../data/demoTimeline';
import { isLocalOnlyTimeline } from '../../domain/permissions/accessPolicy';
export interface Actor {
  uid: string;
  displayName: string | null;
  email: string | null;
}
export interface TimelineSnapshot {
  timeline: TimelineData;
  revision: number;
  minimumRevision?: number;
}
export class RevisionConflict extends Error {
  constructor() {
    super('Получены новые изменения. После сверки сохранение повторится автоматически.');
  }
}
export class InvalidTimeline extends Error {
  constructor(readonly issue: NonNullable<ReturnType<typeof validateTimeline>>) {
    super(issue.message);
  }
}
export type SaveResult =
  | { status: 'saved'; timeline: TimelineData }
  | { status: 'busy' | 'stale' | 'forbidden' | 'conflict' | 'offline' | 'invalid' | 'failed' };

export type ProjectWrite = { timeline: TimelineData; actor: Actor } & (
  { revision: null; baseline?: never } | { revision: number; baseline: TimelineData }
);

export interface ProjectStorage {
  saveLocalTimeline: (timeline: TimelineData, baseline: TimelineData) => void;
  saveTimelineToFirestore: (command: ProjectWrite) => Promise<TimelineSnapshot>;
}
export function createTimeline(user: Actor | null, title: string, startYear: number, endYear: number) {
  return {
    ...createBlankTimeline(
      user?.uid || 'guest',
      user?.displayName || user?.email?.split('@')[0] || 'Гость',
      title,
    ),
    startYear,
    endYear,
  };
}
export function assignCloudIdentity(
  t: TimelineData,
  id: string,
  ownerId: string,
  ownerName: string,
): TimelineData {
  return {
    ...t,
    id,
    ownerId,
    ownerName,
    isDemo: false,
    stories: t.stories.map((s) => ({ ...s, timelineId: id, authorId: ownerId })),
  };
}
export async function saveTimeline(
  storage: ProjectStorage,
  t: TimelineData,
  baseline: TimelineData,
  user: Actor | null,
  revision: number | null,
) {
  const issue = validateTimeline(t);
  if (issue) throw new InvalidTimeline(issue);
  if (!user) {
    if (!isLocalOnlyTimeline(t)) throw new Error('Войдите в аккаунт для сохранения.');
    storage.saveLocalTimeline(t, baseline);
    return { timeline: t, revision: null };
  }
  const local = isLocalOnlyTimeline(t);
  const target = local
    ? assignCloudIdentity(
        t,
        'tl_' + crypto.randomUUID(),
        user.uid,
        user.displayName || user.email?.split('@')[0] || 'Автор',
      )
    : t;
  if (local) return storage.saveTimelineToFirestore({ timeline: target, actor: user, revision: null });
  if (revision === null) throw new RevisionConflict();
  return storage.saveTimelineToFirestore({ timeline: target, actor: user, revision, baseline });
}

export async function openProject(load: (id: string) => Promise<TimelineSnapshot | null>, id: string) {
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(id)) return null;
  const result = await load(id);
  if (result && result.timeline.id !== id) throw new Error('В ответе получена другая шкала.');
  return result;
}
